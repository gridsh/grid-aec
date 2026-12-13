import { describe, expect, it } from 'vitest'
import { limit } from '@ongrid/floorplan/geometry/tolerances'
import type { SvgChild, SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { MARGIN } from '../../drawingSheet'
import { paperSize, type PaperName } from '../../drawingPapers'
import { setTitleBlock, SET_BLOCK_WIDTH, type SetBlockWords } from '../titleBlock'

/**
 * FIX-10: no text of the title block prints under Grid's own least text, and the block, which
 * takes its height from its text, stays inside the frame on every paper of both templates.
 */
const measure = (text: string, size: number): number => 0.6 * size * text.length

const words: SetBlockWords = {
  project: 'Harbour House, 12 Quay Road',
  client: 'A client',
  architect: 'An architect',
  title: 'Ground floor plan',
  scale: '1:50',
  date: '2026-12-12',
  revision: 'B',
  status: 'For permit',
  drawnBy: 'AB',
  checkedBy: 'CD',
  revisions: [
    { letter: 'A', date: '2026-11-01', description: 'First issue for the permit', by: 'AB' },
    { letter: 'B', date: '2026-12-01', description: 'Walls moved after the survey, with a long description that wraps', by: 'CD' },
  ],
}

function texts(nodes: readonly SvgChild[]): SvgNode[] {
  return nodes.flatMap((node) => (typeof node === 'string' ? [] : [...(node.tag === 'text' ? [node] : []), ...texts(node.children)]))
}

describe('FIX-10: the title block meets the least text of a sheet', () => {
  const least = limit('sheetTextLeast')
  const papers: PaperName[] = ['A4', 'A3', 'A1', 'ANSI B', 'Tabloid', 'ARCH D']

  it('prints every label and every revision row at 2 mm or more', () => {
    expect(least).toBe(2)
    for (const withTable of [false, true]) {
      const block = setTitleBlock(measure, { ...words, revisions: withTable ? words.revisions : [] }, SET_BLOCK_WIDTH, 'en')
      const sizes = texts(block.nodes(0, 0)).map((text) => Number(text.attrs['font-size']))
      expect(sizes.length).toBeGreaterThan(10)
      expect(Math.min(...sizes)).toBeGreaterThanOrEqual(least)
    }
  })

  it('takes its height from its text, so the sheet number never changes it', () => {
    const a = setTitleBlock(measure, { ...words, revision: 'B' }, SET_BLOCK_WIDTH, 'en')
    const b = setTitleBlock(measure, { ...words, revision: 'AB' }, SET_BLOCK_WIDTH, 'en')
    expect(b.height).toBe(a.height)
    // Hand-worked, every value on one line: a row is 1.4 + 1.3 x 2 (the label) + 1.3 x its text + 0.6 mm, so
    // project 10.45, title 9.8, scale-date-revision 8.24, status-drawn-checked 8.24 and the number 16.3: 53.03 mm.
    const plain = setTitleBlock(() => 0, { ...words, revisions: [], client: null, architect: null }, SET_BLOCK_WIDTH, 'en')
    expect(plain.height).toBeCloseTo(53.03, 6)
  })

  it.each(papers)('fits inside the frame on %s', (name) => {
    const paper = paperSize(name)
    const block = setTitleBlock(measure, words, SET_BLOCK_WIDTH, 'en')
    expect(block.width).toBeLessThanOrEqual(paper.width - 2 * MARGIN)
    expect(block.height).toBeLessThanOrEqual(paper.height - 2 * MARGIN)
  })
})
