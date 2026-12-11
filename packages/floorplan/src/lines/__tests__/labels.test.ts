/**
 * Labels placed for the least overlap, the same way every time, on a leader only when they must
 * be; figures move clear of them or are left out.
 */
import { describe, expect, it } from 'vitest'
import { placeLabels, yieldFigures, type Box, type LabelAsk } from '../labels'

const OPTIONS = { gap: 0.1, leader: 0.6 }
const overlap = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]

/** Room names on a row of small rooms: each 2 m wide, anchored 1.2 m apart. */
const crowded: LabelAsk[] = Array.from({ length: 9 }, (_, k) => ({ id: `ground/room/r${k}`, anchor: [k * 1.2, (k % 3) * 0.3] as const, width: 2, height: 0.4 }))

describe('placing labels', () => {
  it('leaves a lone label in its first place, by its anchor, with no leader', () => {
    const { placed, overlaps } = placeLabels([{ id: 'ground/room/hall', anchor: [3, 4], width: 1.5, height: 0.4 }], OPTIONS)
    expect(overlaps).toBe(0)
    expect(placed[0]!.place).toBe(0)
    expect(placed[0]!.leader).toBeNull()
    expect(placed[0]!.box[0]).toBeCloseTo(3.1, 12)
  })

  it('clears every overlap a crowded row leaves in the first places', () => {
    const first = crowded.map((l) => [l.anchor[0] + 0.1, l.anchor[1] + 0.1, l.anchor[0] + 2.1, l.anchor[1] + 0.5] as Box)
    let before = 0
    for (let i = 0; i < first.length; i++) for (let j = i + 1; j < first.length; j++) if (overlap(first[i]!, first[j]!)) before++
    expect(before).toBeGreaterThan(5)
    const { placed, overlaps } = placeLabels(crowded, OPTIONS)
    expect(overlaps).toBe(0)
    for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) expect(overlap(placed[i]!.box, placed[j]!.box)).toBe(false)
    // A label standing off its anchor has a leader from it to its box.
    for (const p of placed.filter((l) => l.place >= 8)) {
      const anchor = crowded.find((l) => l.id === p.id)!.anchor
      expect(p.leader![0]).toEqual(anchor)
    }
  })

  it('places the same labels the same way every time', () => {
    expect(placeLabels(crowded, OPTIONS)).toEqual(placeLabels(crowded, OPTIONS))
  })

  it('keeps off annotations already placed and parts it does not name', () => {
    const label: LabelAsk = { id: 'ground/room/hall', anchor: [0, 0], width: 1, height: 0.3 }
    const { placed } = placeLabels([label], { ...OPTIONS, obstacles: [[0, 0, 2, 1]], parts: new Map([['ground/room/hall', [-5, -5, 5, 5] as Box], ['ground/item/sofa', [-2, -1, 0, 0] as Box]]) })
    expect(overlap(placed[0]!.box, [0, 0, 2, 1])).toBe(false)
    expect(overlap(placed[0]!.box, [-2, -1, 0, 0])).toBe(false)
  })
})

describe('figures after the labels', () => {
  it('slides a figure clear of a label by the least it must, and leaves out one that cannot clear', () => {
    const labels: Box[] = [[0, 0, 2, 0.4]]
    const { kept, dropped } = yieldFigures(
      [
        { part: 'figure/a', box: [1.5, -0.2, 2.1, 1.5], slide: 1.5 },
        { part: 'figure/b', box: [0.5, -0.2, 1.1, 1.5], slide: 0.2 },
        { part: 'figure/c', box: [5, 0, 5.6, 1.7], slide: 1.5 },
      ],
      labels,
      0.05
    )
    expect(dropped).toEqual(['figure/b'])
    expect(kept.map((f) => f.part)).toEqual(['figure/a', 'figure/c'])
    expect(kept[0]!.moved).toBeCloseTo(0.55, 12)
    expect(kept[1]!.moved).toBe(0)
    for (const f of kept) expect(overlap(f.box, [-0.05, -0.05, 2.05, 0.45])).toBe(false)
  })
})
