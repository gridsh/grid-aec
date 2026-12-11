/**
 * The styles: pens by role, the hand (overshoot of 1 to 3 mm, a wobble that stays within its
 * reach, a taper, two passes, a halo where a line ends against a nearer one), seeded so it repeats,
 * never in a CAD file; dense lines thinned; glass and distance; tints told apart by people with
 * each common colour blindness.
 */
import { describe, expect, it } from 'vitest'
import type { WeighedLine } from '../../weights'
import { STYLES, STYLE_NAMES, USE_TINTS, handLine, lineStrokes, onPaper, smoothNoise, thinned, type Hand } from '..'

const line = (path: string, points: [number, number][], extra: Partial<WeighedLine> = {}): WeighedLine => ({
  path,
  part: { floor: 'ground', kind: 'wall', id: path },
  kind: 'outline',
  points,
  depth: 0,
  qi: 0,
  hiddenBy: [],
  behindGlass: false,
  role: 'near',
  tier: 0,
  pen: 'fine',
  ...extra,
})

/** 1:100: a tenth of a metre a millimetre. */
const PAPER = { perMillimetre: 0.1, scale: 100, seed: 7 }
const SKETCH = STYLES.sketch.hand as Hand

describe('the hand', () => {
  it('runs a line 1 to 3 mm past each end, on its own line', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { points } = handLine(
        [
          [0, 0],
          [100, 0],
        ],
        0.25,
        SKETCH,
        seed,
        0
      )
      const [first, last] = [points[0]!, points[points.length - 1]!]
      // The wobble fades to nothing at the ends, so they lie on the line, past its ends.
      expect(first[1]).toBeCloseTo(0, 12)
      expect(last[1]).toBeCloseTo(0, 12)
      expect(-first[0]).toBeGreaterThanOrEqual(1)
      expect(-first[0]).toBeLessThanOrEqual(3)
      expect(last[0] - 100).toBeGreaterThanOrEqual(1)
      expect(last[0] - 100).toBeLessThanOrEqual(3)
    }
  })

  it('wobbles within its reach, smoothly, and tapers toward its ends', () => {
    const { points, widths } = handLine(
      [
        [0, 0],
        [200, 0],
      ],
      0.3,
      SKETCH,
      3,
      0
    )
    const across = points.map((p) => Math.abs(p[1]))
    expect(Math.max(...across)).toBeLessThanOrEqual(SKETCH.wobble + 1e-12)
    expect(Math.max(...across)).toBeGreaterThan(SKETCH.wobble / 10)
    // Smooth: from one millimetre to the next it turns by little.
    for (let i = 1; i < points.length; i++) expect(Math.abs(points[i]![1] - points[i - 1]![1])).toBeLessThan(0.1)
    expect(widths[0]).toBeCloseTo(0.3 * SKETCH.taper, 12)
    expect(Math.max(...widths)).toBeCloseTo(0.3, 3)
  })

  it('repeats with its seed and changes with another', () => {
    const noise = smoothNoise(11, 10)
    expect([0, 5, 12.5, 30].map(noise)).toEqual([0, 5, 12.5, 30].map(smoothNoise(11, 10)))
    const lines = [line('ground/wall/A', [[0, 0], [8, 0]]), line('ground/wall/B', [[8, 0], [8, 5]])]
    const a = lineStrokes(lines, STYLES.sketch, PAPER)
    expect(lineStrokes(lines, STYLES.sketch, PAPER)).toEqual(a)
    expect(lineStrokes(lines, STYLES.sketch, { ...PAPER, seed: 8 })).not.toEqual(a)
    // Two passes, the second finer.
    expect(a.length).toBe(4)
  })

  it('never wobbles in a CAD file: the lines are the drawing’s own', () => {
    const lines = [line('ground/wall/A', [[0, 0], [8, 0], [8, 5]])]
    const strokes = lineStrokes(lines, STYLES.sketch, { ...PAPER, forCad: true })
    expect(strokes).toHaveLength(1)
    expect(strokes[0]!.points).toEqual(lines[0]!.points.map((p) => onPaper(p, 0.1)))
  })

  it('stops a line 0.8 mm short of a nearer line it ends against, and does not run it past there', () => {
    const near = line('ground/wall/near', [[0, 0], [10, 0]], { depth: 0 })
    // A farther line coming down onto the nearer one, ending on it at (5, 0).
    const far = line('ground/wall/far', [[5, 4], [5, 0]], { depth: 2, role: 'back', tier: 1, pen: 'finest' })
    const strokes = lineStrokes([near, far], STYLES.sketch, PAPER)
    const farFirst = strokes.find((s) => s.points.some((p) => Math.abs(p[0] - 50) < 1e-9 && p[1] < -30))!
    const end = farFirst.points[farFirst.points.length - 1]!
    // On paper (y down), the nearer line is at y = 0; the farther one ends 0.8 mm above it.
    expect(end[0]).toBeCloseTo(50, 9)
    expect(end[1]).toBeCloseTo(-SKETCH.halo, 9)
  })

  it('runs past a corner where two lines end together, whichever is nearer: no halo there', () => {
    const near = line('ground/wall/near', [[0, 0], [10, 0]], { depth: 0 })
    // A farther line ending where the nearer one ends: a corner, not a line passing behind.
    const far = line('ground/wall/far', [[10, 4], [10, 0]], { depth: 2, role: 'back', tier: 1, pen: 'finest' })
    for (let seed = 1; seed <= 10; seed++) {
      const strokes = lineStrokes([near, far], STYLES.sketch, { ...PAPER, seed })
      const farFirst = strokes.find((s) => s.points.some((p) => Math.abs(p[0] - 100) < 1e-9 && p[1] < -30))!
      const end = farFirst.points[farFirst.points.length - 1]!
      // On paper (y down) the corner is at (100, 0): the farther line runs 1 to 3 mm past it.
      expect(end[0]).toBeCloseTo(100, 9)
      expect(end[1]).toBeGreaterThanOrEqual(1)
      expect(end[1]).toBeLessThanOrEqual(3)
    }
  })
})

describe('pens, glass, distance and dense lines', () => {
  it('draws the cut heaviest, then the profile, then lighter by depth, from the drafting table at 1:100', () => {
    const strokes = lineStrokes(
      [
        line('a', [[0, 0], [1, 0]], { role: 'cut', pen: 'cut', kind: 'cut' }),
        line('b', [[0, 1], [1, 1]], { pen: 'medium' }),
        line('c', [[0, 2], [1, 2]], { pen: 'fine' }),
        line('d', [[0, 3], [1, 3]], { role: 'back', pen: 'finest' }),
      ],
      STYLES.ink,
      PAPER
    )
    expect(strokes.map((s) => s.widths[0])).toEqual([0.5, 0.25, 0.18, 0.13])
  })

  it('draws lines seen through glass finer in ink, and leaves them out in a sketch', () => {
    const behind = line('g', [[0, 0], [1, 0]], { behindGlass: true })
    expect(lineStrokes([behind], STYLES.ink, PAPER)[0]!.widths[0]).toBeCloseTo(0.18 * 0.6, 12)
    expect(lineStrokes([behind], STYLES.sketch, PAPER)).toEqual([])
  })

  it('draws what lies past the distant area lighter in charcoal', () => {
    const strokes = lineStrokes([line('n', [[0, 0], [1, 0]], { depth: 5 }), line('f', [[0, 1], [1, 1]], { depth: 40 })], STYLES.charcoal, { ...PAPER, forCad: true })
    expect(strokes.map((s) => s.opacity)).toEqual([1, 0.45])
  })

  it('thins louvres 0.2 mm apart on paper to the style’s least spacing', () => {
    const louvres = Array.from({ length: 10 }, (_, i) => ({ points: [[0, i * 0.2], [30, i * 0.2]] as [number, number][] }))
    const kept = thinned(louvres, 0.35)
    expect(kept.map((l) => l.points[0]![1])).toEqual([0, 0.4, 0.8, 1.2, 1.6].map((v) => expect.closeTo(v, 12)))
  })

  it('keeps the heavier of two lines too near each other, wherever it comes in the drawing', () => {
    const frame = line('ground/frame/w', [[0, 0.02], [3, 0.02]], { pen: 'finest', role: 'opening' })
    const wall = line('ground/wall/a', [[0, 0], [3, 0]], { pen: 'medium' })
    const strokes = lineStrokes([frame, wall], STYLES.sketch, { ...PAPER, forCad: true })
    expect(strokes).toHaveLength(1)
    expect(strokes[0]!.points[0]![1]).toBeCloseTo(0, 12)
  })

  it('has six styles', () => {
    expect([...STYLE_NAMES]).toEqual(['ink', 'fine', 'sketch', 'charcoal', 'blueprint', 'competition'])
    expect(STYLES.blueprint.paper).toBe('#163b6b')
  })
})

describe('tints by use', () => {
  // Machado, Oliveira and Fernandes (2009), severity 1, on linear RGB.
  const SIGHT: Record<string, number[][]> = {
    normal: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
    protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
    deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
    tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
  }
  const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  const lab = ([r, g, b]: number[]) => {
    const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116)
    const [x, y, z] = [(0.4124 * r! + 0.3576 * g! + 0.1805 * b!) / 0.95047, 0.2126 * r! + 0.7152 * g! + 0.0722 * b!, (0.0193 * r! + 0.1192 * g! + 0.9505 * b!) / 1.08883]
    return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))]
  }

  it('tells every two tints apart by at least 10 ΔE with normal sight and each colour blindness', () => {
    for (const [sight, m] of Object.entries(SIGHT)) {
      const seen = USE_TINTS.map((hex) => {
        const c = [1, 3, 5].map((i) => linear(parseInt(hex.slice(i, i + 2), 16) / 255))
        return lab(m.map((row) => Math.min(1, Math.max(0, row[0]! * c[0]! + row[1]! * c[1]! + row[2]! * c[2]!))))
      })
      for (let i = 0; i < seen.length; i++)
        for (let j = i + 1; j < seen.length; j++) expect(Math.hypot(...seen[i]!.map((v, k) => v - seen[j]![k]!)), `${sight} ${USE_TINTS[i]} ${USE_TINTS[j]}`).toBeGreaterThanOrEqual(10)
    }
  })
})
