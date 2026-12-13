import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { FILE_LANGUAGES, loadLanguage } from '@ongrid/floorplan/messages'
import { flat } from '@ongrid/floorplan/test-support/plans'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { el, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { loadPlan } from '../../command/plan'
import { runGrid } from '../../command/main'
import { openProject } from '../../fs/projectFiles'
import { printedPage, type InkMeasure, type PrintedPage } from '../../sheet/set/printed'
import { SCHEDULE_ROW_MARK } from '../../sheet/set/schedules'
import { unitsIn } from '../checks/sheetUnits'
import { constructionOf } from '../construction'
import type { CiConstruction, CiSheet } from '../context'
import { ciSetInMemory } from '../read'
import { buildOnce, firstDifference, REPEAT_KINDS, repeatFindingsOf } from '../repeat'
import { ciLines, runCi, type CiResult } from '../run'

/**
 * QAR-24: grid ci's checks of the construction set's sheets, each on a page whose answer is worked
 * out by hand, and on the set Grid builds from the flat.
 *
 * The hand-made pages are read with a measure of their own, so their boxes are known: a letter is
 * 0.6 of the size wide, its ink 0.7 of the size above the foot line and 0.2 below it.
 */
const ink: InkMeasure = (text) => ({ width: 0.6 * text.length, left: 0, right: 0.6 * text.length, ascent: 0.7, descent: 0.2 })

/** A3 across, in millimetres, its paper first. */
const paper = (): SvgNode => el('rect', { 'data-part': 'paper', x: 0, y: 0, width: 420, height: 297, fill: '#ffffff' })
const note = (x: number, y: number, size: number, text = 'Note'): SvgNode => el('text', { x, y, 'font-size': size, fill: '#000000' }, [text])
/** A wall's line half a millimetre wide, from x 50 to 150 along y 100. */
const wallLine = (): SvgNode => el('line', { 'data-part': 'wall-outline', x1: 50, y1: 100, x2: 150, y2: 100, stroke: '#000000', 'stroke-width': 0.5 })

function sheet(nodes: readonly SvgNode[], more: Partial<CiSheet> = {}): CiSheet {
  return { number: 'A-03', title: 'Ground floor plan', family: 'plans', printed: printedPage([paper(), ...nodes], ink), ...more }
}

function ci(sheets: readonly CiSheet[], plan: FloorPlan = flat(), given: readonly string[] = []): CiResult {
  return runCi({ ...ciSetInMemory(plan), construction: { sheets, plan, given } })
}

const lines = (result: CiResult, code: string): string[] => result.findings.filter((f) => f.code === code).map((f) => f.line)

describe('sheet/text-over-line', () => {
  it('fails a 2.5 mm note over a wall line, naming it and the move that clears it', () => {
    // The note's ink runs from y 98.75 (its top) to 101.00 (its foot); the line's from 99.75 to 100.25.
    // Up clears it at 1.20 mm, when its foot is 0.05 mm into the line; down would take 1.45, to 1.5.
    const result = ci([sheet([wallLine(), note(90, 100.5, 2.5)])])
    expect(lines(result, 'sheet/text-over-line')).toEqual([
      'warn sheet/text-over-line Sheet A-03 "Ground floor plan": the text "Note" is over a wall\'s line; move it 1.2 mm up, clear of every line and text',
    ])
  })

  it('passes the note moved clear by that, and not by a tenth less', () => {
    expect(lines(ci([sheet([wallLine(), note(90, 100.5 - 1.2, 2.5)])]), 'sheet/text-over-line')).toEqual([])
    expect(lines(ci([sheet([wallLine(), note(90, 100.5 - 1.1, 2.5)])]), 'sheet/text-over-line')).toHaveLength(1)
  })

  it('does not count a line a white box drawn after it hides, as a tag\'s box does', () => {
    const box = el('rect', { x: 88, y: 97, width: 10, height: 6, fill: '#ffffff', stroke: 'none' })
    expect(lines(ci([sheet([wallLine(), box, note(90, 100.5, 2.5)])]), 'sheet/text-over-line')).toEqual([])
  })

  it('fails a text set over another, naming the one under it', () => {
    const result = ci([sheet([note(200, 50, 2.5, 'Kitchen'), note(203, 50.5, 2.5, 'W07')])])
    expect(lines(result, 'sheet/text-over-line')).toHaveLength(1)
    expect(lines(result, 'sheet/text-over-line')[0]).toMatch(/^warn sheet\/text-over-line Sheet A-03 "Ground floor plan": the text "W07" is over the text "Kitchen"; move it /)
  })
})

describe('sheet/text-small', () => {
  /** A drawing at 1:100 on the A3: a metre of it is 10 mm of paper. */
  const drawing = (size: number): SvgNode => el('svg', { x: 10, y: 10, width: 400, height: 277, viewBox: '0 0 40 27.7' }, [note(5, 5, size)])

  it('fails a note at 1:100 written 1.8 mm high on A3, with 1.8 mm, 2.0 mm needed', () => {
    expect(lines(ci([sheet([drawing(0.18)])]), 'sheet/text-small')).toEqual([
      'warn sheet/text-small Sheet A-03 "Ground floor plan": "Note": 1.8 mm, 2.0 mm needed; text 2.0 mm high or more',
    ])
  })

  it('passes it at 2.0 mm, and tells a sheet\'s texts of one height in one line', () => {
    expect(lines(ci([sheet([drawing(0.2)])]), 'sheet/text-small')).toEqual([])
    const labels = ['PROJECT', 'TITLE', 'SCALE', 'DATE'].map((text, i) => note(300, 250 + 4 * i, 1.8, text))
    expect(lines(ci([sheet(labels)]), 'sheet/text-small')).toEqual([
      'warn sheet/text-small Sheet A-03 "Ground floor plan": "PROJECT", "TITLE", "SCALE" and 1 more: 1.8 mm, 2.0 mm needed; text 2.0 mm high or more',
    ])
  })
})

describe('sheet/tag-unscheduled and sheet/tag-undrawn', () => {
  const tag = (text: string, id: string): SvgNode =>
    el('g', { 'data-part': 'schedule-mark', 'data-of': 'opening', 'data-id': id }, [note(20 + 10 * Number(text.slice(1)), 40, 2.5, text)])
  const row = (text: string, i: number): SvgNode => el('text', { 'data-part': SCHEDULE_ROW_MARK, x: 20, y: 40 + 6 * i, 'font-size': 2.5, fill: '#000000' }, [text])
  const schedule = (marks: readonly string[]): CiSheet => sheet(marks.map(row), { number: 'A-05', title: 'Door and window schedule', family: 'schedules' })

  it('fails a sheet showing D5 with no D5 in the door schedule, naming D5', () => {
    const plans = sheet(['D1', 'D2', 'D3', 'D4', 'D5'].map((mark, i) => tag(mark, `d${i + 1}`)))
    const result = ci([plans, schedule(['D1', 'D2', 'D3', 'D4'])])
    expect(lines(result, 'sheet/tag-unscheduled')).toEqual([
      'fail sheet/tag-unscheduled Tag "D5": drawn on sheet A-03, in no row of the door and window schedule; a tag the door and window schedule lists: "D1", "D2", "D3" and 1 more',
    ])
    expect(result.pass).toBe(false)
  })

  describe('on the set Grid builds from the flat', () => {
    let dir: string
    let built: Extract<CiConstruction, { sheets: unknown }>
    beforeAll(async () => {
      dir = mkdtempSync(join(tmpdir(), 'grid-ci-sheets-'))
      writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
      writeFileSync(join(dir, 'plan.json'), JSON.stringify(flat()))
      const project = openProject(dir, dir, 'project')
      const made = await constructionOf(project, 'plan.json', loadPlan(project, 'plan.json'))
      if ('problem' in made) throw new Error(made.problem)
      built = made
    }, 120_000)
    afterAll(() => rmSync(dir, { recursive: true, force: true }))

    /** The set with one sheet's texts filtered. */
    const without = (number: string, drop: (text: PrintedPage['texts'][number]) => boolean): CiSheet[] =>
      built.sheets.map((s) => (s.number === number ? { ...s, printed: { ...s.printed, texts: s.printed.texts.filter((t) => !drop(t)) } } : s))

    it('passes as built: every tag in its schedule, every scheduled tag drawn, one unit, no trace', () => {
      // The ground floor plan (A-02) draws D1 to D4, W1 and W2 and the walls' W01 to W13; the schedule (A-06) lists D1 to D4, W1 and W2.
      // SHT-101: the flat's set is on A2 at 1:50, its elevations on two sheets, so the schedule is A-06.
      const result = ci(built.sheets, built.plan, built.given)
      expect(result.findings.filter((f) => f.severity === 'fail')).toEqual([])
      expect(result.checks).toContain('the sheets\' tags in their schedules')
    })

    it('fails the schedule without D2\'s row, and the plan without door d_bb\'s tag D1', () => {
      const unscheduled = ci(without('A-06', (t) => t.text === 'D2'), built.plan, built.given)
      expect(lines(unscheduled, 'sheet/tag-unscheduled')).toEqual([
        'fail sheet/tag-unscheduled Tag "D2": drawn on sheet A-02, in no row of the door and window schedule; a tag the door and window schedule lists: "D1", "D3", "D4" and 2 more',
      ])
      const undrawn = ci(without('A-02', (t) => t.text === 'D1'), built.plan, built.given)
      expect(lines(undrawn, 'sheet/tag-undrawn')).toEqual([
        'fail sheet/tag-undrawn Tag "D1": listed in the door and window schedule for Door "d_bb" on Floor "Ground floor", drawn on no sheet; the tag on the plan of Floor "Ground floor"',
      ])
      const wall = ci(without('A-02', (t) => t.text === 'WT05'), built.plan, built.given)
      expect(lines(wall, 'sheet/tag-undrawn')).toHaveLength(1)
      expect(lines(wall, 'sheet/tag-undrawn')[0]).toMatch(/^fail sheet\/tag-undrawn Tag "WT05": listed in the wall take-off for Wall "\w+" on Floor "Ground floor", drawn on no sheet;/)
    })
  })
})

describe('sheet/unit-mixed', () => {
  it('reads the units a figure is written in, and no scale or angle as one', () => {
    expect(unitsIn('2.40 m')).toEqual([{ of: 'length', unit: 'm' }])
    expect(unitsIn('900 mm')).toEqual([{ of: 'length', unit: 'mm' }])
    expect(unitsIn('7\'-10"')).toEqual([{ of: 'length', unit: 'ft-in' }])
    expect(unitsIn('12.40 m²')).toEqual([{ of: 'area', unit: 'm²' }])
    expect(unitsIn('Area (sq ft)')).toEqual([{ of: 'area', unit: 'sq ft' }])
    expect(unitsIn('1:100')).toEqual([])
    expect(unitsIn('1/4" = 1\'-0"')).toEqual([])
    expect(unitsIn('14.00 m, 90°00′')).toEqual([{ of: 'length', unit: 'm' }])
    expect(unitsIn('Bedroom 2')).toEqual([])
  })

  it('fails a metric sheet with a figure in millimetres and one in feet and inches, and passes it in metres', () => {
    const texts = [note(20, 20, 2.5, '2.40 m'), note(20, 30, 2.5, '900 mm'), note(20, 40, 2.5, '7\'-10"'), note(20, 50, 2.5, '1:100')]
    expect(lines(ci([sheet(texts)]), 'sheet/unit-mixed')).toEqual([
      'fail sheet/unit-mixed Sheet A-03 "Ground floor plan": figures in mm ("900 mm") and feet and inches ("7\'-10\\""); every length in m and every area in m², the plan\'s units',
    ])
    expect(lines(ci([sheet([note(20, 20, 2.5, '2.40 m'), note(20, 30, 2.5, '12.40 m²')])]), 'sheet/unit-mixed')).toEqual([])
  })

  it('holds a sheet to the plan\'s display: in feet and inches, a figure in metres fails', () => {
    const plan = { ...flat(), display: { length: 'ft-in', area: 'ft2' } } as FloorPlan
    expect(lines(ci([sheet([note(20, 20, 2.5, '7\'-10"'), note(20, 30, 2.5, '133.5 sq ft')])], plan), 'sheet/unit-mixed')).toEqual([])
    expect(lines(ci([sheet([note(20, 20, 2.5, '2.40 m')])], plan), 'sheet/unit-mixed')).toEqual([
      'fail sheet/unit-mixed Sheet A-03 "Ground floor plan": figures in m ("2.40 m"); every length in feet and inches and every area in sq ft, the plan\'s units',
    ])
  })
})

describe('sheet/software-trace', () => {
  beforeAll(async () => {
    for (const language of FILE_LANGUAGES) await loadLanguage(language)
  })

  it('fails an id, Grid\'s name and a tool\'s name, each by the text that prints it', () => {
    const texts = ['Door d_hk', 'Drawn with Grid', 'See grid_view'].map((text, i) => note(20, 20 + 6 * i, 2.5, text))
    expect(lines(ci([sheet(texts)]), 'sheet/software-trace')).toEqual([
      'fail sheet/software-trace Sheet A-03 "Ground floor plan": prints the id "d_hk" in "Door d_hk", Grid\'s name in "Drawn with Grid" and the tool name "grid_view" in "See grid_view"; the plan\'s names and the firm\'s words, with no id or software name',
    ])
  })

  it('passes the names the person wrote, a mark Grid prints and an id that is a plain word', () => {
    // "hall" is the flat's room id, a plain word; "Grid Studio" is the firm's name, the person's own.
    const texts = ['Hall', 'Grid Studio', 'the hall', 'D1'].map((text, i) => note(20, 20 + 6 * i, 2.5, text))
    expect(lines(ci([sheet(texts)], flat(), ['Grid Studio']), 'sheet/software-trace')).toEqual([])
  })
})

describe('the sheet checks in grid ci', () => {
  it('run only on a set that was built, and warn of one Grid could not make', () => {
    const plain = runCi(ciSetInMemory(flat()))
    expect(plain.checks).not.toContain('the construction set made')
    const unmade = runCi({ ...ciSetInMemory(flat()), construction: { problem: 'no canvas here' } })
    expect(unmade.checks).toContain('the construction set made')
    expect(lines(unmade, 'sheet/not-built')).toEqual([
      'warn sheet/not-built The construction set: not made: no canvas here; a set grid sheet can make, for its sheets to be checked',
    ])
    expect(unmade.pass).toBe(true)
  })

  it('gives three warnings of one code in the answer\'s lines and counts the rest, with every one in the findings', () => {
    // Five sheets, each with the note 1.2 mm too low over its wall line: five warnings of one code.
    const five = ['A-01', 'A-02', 'A-03', 'A-04', 'A-05'].map((number) => sheet([wallLine(), note(90, 100.5, 2.5)], { number }))
    const result = ci(five)
    expect([result.warns, lines(result, 'sheet/text-over-line').length]).toEqual([5, 5])
    const over = (number: string): string => `warn sheet/text-over-line Sheet ${number} "Ground floor plan": the text "Note" is over a wall's line; move it 1.2 mm up, clear of every line and text`
    expect(ciLines(result)).toEqual([
      over('A-01'),
      over('A-02'),
      over('A-03'),
      '… and 2 more sheet/text-over-line: the findings of grid ci --json and of grid_ci list every one.',
      'ci: pass',
    ])
    // Three are given whole, with no line counting none.
    expect(ciLines(ci(five.slice(0, 3)))).toEqual([over('A-01'), over('A-02'), over('A-03'), 'ci: pass'])
  })
})

describe('grid ci --repeat', () => {
  it('finds the first byte two builds part at, for each file that differs', () => {
    const same = new Uint8Array([1, 2, 3, 4])
    expect(firstDifference(same, new Uint8Array([1, 2, 3, 4]))).toBeNull()
    expect(firstDifference(same, new Uint8Array([1, 2, 9, 4]))).toBe(2)
    expect(firstDifference(same, new Uint8Array([1, 2, 3]))).toBe(3)
    const found = repeatFindingsOf({ pdf: null, svg: same }, { pdf: null, svg: new Uint8Array([1, 2, 3, 5]) })
    expect(found.map((f) => f.line)).toEqual(['fail sheet/bytes-differ The plan drawn as an SVG: two builds of the same plan part at byte 3, of 4 and 4 bytes; the same bytes from every build'])
    expect(repeatFindingsOf({ pdf: same, svg: same }, { pdf: new Uint8Array([1, 2, 3, 4]), svg: same })).toEqual([])
  })

  it('builds the construction set\'s PDF and the plan\'s SVG, and no DXF or IFC', () => {
    expect(REPEAT_KINDS).toEqual(['pdf', 'svg'])
  })

  describe('on a project', () => {
    const dir = mkdtempSync(join(tmpdir(), 'grid-ci-repeat-'))
    writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
    writeFileSync(join(dir, 'plan.json'), JSON.stringify(flat()))
    afterAll(() => rmSync(dir, { recursive: true, force: true }))
    const grid = async (...args: string[]): Promise<{ status: number; out: string }> => {
      let out = ''
      const status = await runGrid(args, { stdout: (text) => (out += text), stderr: () => undefined, stdoutIsTerminal: false, cwd: dir })
      return { status, out }
    }

    it('passes the flat, built twice the same, and lists the check', async () => {
      const run = await grid('ci', 'plan.json', '--repeat', '--json')
      expect(run.status).toBe(0)
      const data = JSON.parse(run.out) as Record<string, unknown>
      expect(data['checks']).toContain('the same plan builds the same bytes')
      expect((data['findings'] as { code: string }[]).filter((f) => f.code === 'sheet/bytes-differ')).toEqual([])
      const text = await grid('ci', '--repeat')
      expect(text.status).toBe(0)
      expect(text.out.trimEnd().split('\n').at(-1)).toBe('ci: pass')
    }, 120_000)

    it('builds exactly a PDF and an SVG, the same bytes twice at one date', async () => {
      const project = openProject(dir, dir)
      const date = '2026-01-01T00:00:00.000Z'
      const first = await buildOnce(project, 'plan.json', date)
      const second = await buildOnce(project, 'plan.json', date)
      expect(Object.keys(first).sort()).toEqual(['pdf', 'svg'])
      expect(first.pdf).toBeInstanceOf(Uint8Array)
      expect(first.svg).toBeInstanceOf(Uint8Array)
      expect(Buffer.from(first.pdf!).subarray(0, 5).toString('latin1')).toBe('%PDF-')
      expect(new TextDecoder().decode(first.svg!)).toMatch(/^<svg/)
      expect(repeatFindingsOf(first, second)).toEqual([])
    }, 120_000)

    it('refuses --repeat with --plans-only', async () => {
      expect((await grid('ci', '--plans-only', '--repeat', 'plan.json')).status).toBe(2)
    })
  })
})
