import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { labPlanText } from '@ongrid/floorplan/test-support/lab'
import { openProject } from '../../fs/projectFiles'
import { drawFile, sectionAsked } from '../draw'
import { parseOptions, textsOf } from '../options'
import { loadPlan } from '../plan'
import { readSectionOptions, sectionCuts, SECTION_SET_MAX } from '../sectionSet'

/** SHT-34: a set of sections, each with its own letter and title, from `--section` given more than once. */

const line = (y: number) => ({ from: { x: 0, y }, to: { x: 9, y }, toward: 'left' as const })

describe('a set of sections', () => {
  it('gives each section without a letter the next free one, in order', () => {
    const cuts = sectionCuts([{ line: line(1) }, { line: line(2), label: 'A' }, { line: line(3) }, { line: line(4), label: '7' }], 'cuts')
    expect(cuts.map((c) => c.label)).toEqual(['B', 'A', 'C', '7'])
  })

  it('keeps a title, trimmed, and leaves a blank one out', () => {
    const [a, b] = sectionCuts([{ line: line(1), title: '  Through the stair ' }, { line: line(2), title: ' ' }], 'cuts')
    expect(a!.title).toBe('Through the stair')
    expect(b!.title).toBeUndefined()
  })

  it('refuses two sections with one letter, a letter that is no letter, a title of two lines and too many sections', () => {
    expect(() => sectionCuts([{ line: line(1), label: 'B' }, { line: line(2), label: 'b' }], 'cuts')).toThrow('cuts names section b twice: give each section its own letter.')
    expect(() => sectionCuts([{ line: line(1), label: 'A-A' }], 'cuts')).toThrow('cuts takes a section\'s letter as one to three letters or digits, such as A, B or 1: got "A-A".')
    expect(() => sectionCuts([{ line: line(1), title: 'one\ntwo' }], 'cuts')).toThrow('cuts has a title that holds a line break')
    const many = Array.from({ length: SECTION_SET_MAX + 1 }, (_, i) => ({ line: line(i) }))
    expect(() => sectionCuts(many, 'cuts')).toThrow(`cuts takes at most ${SECTION_SET_MAX} sections at once: got ${SECTION_SET_MAX + 1}.`)
  })
})

describe('--section given more than once', () => {
  it('is kept in order by the option reader, while other options are still refused when repeated', () => {
    const parsed = parseOptions('draw', ['plan.json', '--section', 'A=0,1:9,1', '--section=B Through the stair=4,-1:4,10'], { '--section': { takesValue: true, repeats: true, help: '' } })
    expect(textsOf(parsed, '--section')).toEqual(['A=0,1:9,1', 'B Through the stair=4,-1:4,10'])
    expect(() => parseOptions('draw', ['--floor', 'a', '--floor', 'b'], { '--floor': { takesValue: true, help: '' } })).toThrow('--floor was given more than once. Give it once.')
  })

  it('reads a letter and a title before the line, and a line alone', () => {
    const cuts = readSectionOptions(['0,1:9,1', 'C Through the stair=4,-1:4,10', 'D=1,1:2,2'], 'right')
    expect(cuts.map((c) => [c.label, c.title ?? null, c.line.toward])).toEqual([['A', null, 'right'], ['C', 'Through the stair', 'right'], ['D', null, 'right']])
    expect(cuts[1]!.line.from).toEqual({ x: 4, y: -1 })
    expect(() => readSectionOptions(['=0,1:9,1'], 'left')).toThrow('--section takes [<letter>[ <title>]=]x1,y1:x2,y2 in metres')
    expect(() => readSectionOptions(['B=0,1'], 'left')).toThrow('--section takes the line to cut along as x1,y1:x2,y2')
  })

  it('marks every line with --marks section, and draws one section under its own letter', () => {
    const marked = sectionAsked({ png: false, sections: ['0,1:9,1', 'B=4,-1:4,10'], marks: 'section' })
    expect(marked.section).toBeNull()
    expect(marked.marks?.section).toBeNull()
    expect(marked.marks?.sections?.map((s) => s.label)).toEqual(['A', 'B'])
    const one = sectionAsked({ png: false, sections: ['B Through the stair=4,-1:4,10'] })
    expect(one.named).toEqual({ label: 'B', title: 'Through the stair' })
    // One plain line is drawn and marked as it always was, as Section A–A.
    expect(sectionAsked({ png: false, section: '0,1:9,1', sections: ['0,1:9,1'] }).named).toBeUndefined()
  })

  it('refuses several sections to draw without --marks section: grid draw writes one picture', () => {
    expect(() => sectionAsked({ png: false, sections: ['0,1:9,1', '4,-1:4,10'] })).toThrow('grid draw writes one picture: give one --section to draw that section, or add section to --marks')
  })
})

describe('grid draw with a set of sections', () => {
  const made: string[] = []
  afterAll(() => {
    for (const path of made) rmSync(path, { recursive: true, force: true })
  })
  const loaded = () => {
    const dir = mkdtempSync(join(tmpdir(), 'grid-section-set-'))
    made.push(dir)
    writeFileSync(join(dir, 'plan.json'), labPlanText('A/scenarios/townhouse.json'))
    const project = openProject(dir, dir)
    return { project, plan: loadPlan(project, 'plan.json') }
  }

  it('marks each line on the plan with its own letter', async () => {
    const { project, plan } = loaded()
    const drawn = await drawFile(plan, { png: false, sections: ['0,2.5:9,2.5', 'B=4.9,13:4.9,-2'], marks: 'section' }, 1, 'technical', project)
    const svg = drawn.file as string
    expect(svg).toContain('data-label="A"')
    expect(svg).toContain('data-label="B"')
  })

  it('draws one section titled by its letter and title', async () => {
    const { project, plan } = loaded()
    const drawn = await drawFile(plan, { png: false, sections: ['B Through the stair=4.9,-2:4.9,13'] }, 1, 'technical', project)
    expect(drawn.file as string).toContain('Section B–B: Through the stair')
  })
})
