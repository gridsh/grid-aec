/**
 * The plan's line scene for a drawing: its items and trees drawn at the level the drawing calls
 * for, the full shape wherever a cut passes through, and the building as it always was.
 */
import { describe, expect, it } from 'vitest'
import { writeLineScene } from '../../../picture/contracts/scene'
import type { LineFace } from '../../../picture/contracts/scene'
import { lineScene } from '../../scene'
import { lineSceneAt, levelOf, type Drawing } from '../drawing'
import { boxOf, type Body } from '../forms'
import { apart, outlineOf, VIEWS } from './outline'
import { fixture, furnished } from './furnished'

const byPart = (faces: readonly LineFace[]): Map<string, LineFace[]> => {
  const parts = new Map<string, LineFace[]>()
  for (const face of faces) parts.set(face.part, [...(parts.get(face.part) ?? []), face])
  return parts
}
const items = (faces: readonly LineFace[]): Map<string, LineFace[]> => new Map([...byPart(faces)].filter(([part]) => part.split('/')[1] === 'item'))
const trees = (faces: readonly LineFace[]): Map<string, LineFace[]> => new Map([...byPart(faces)].filter(([part]) => part.split('/')[1] === 'tree'))
const withoutTrees = (faces: readonly LineFace[]): LineFace[] => faces.filter((face) => face.part.split('/')[1] !== 'tree')

const plans = ['glass-office', 'gable-house', 'terrace-row'].map((name) => ({ name, plain: fixture(name), plan: furnished(fixture(name)) }))
const elevation = (scale: number): Drawing => ({ kind: 'elevation', scale })

describe('the line scene for a drawing', () => {
  it('has furniture to draw: every building furnished has items on its floors and four trees', () => {
    for (const { name, plan } of plans) {
      expect(items(lineScene(plan).faces).size, name).toBeGreaterThan(3)
      expect(plan.site?.things?.filter((t) => t.kind === 'tree')).toHaveLength(4)
    }
  })

  for (const { name, plain, plan } of plans) {
    describe(name, () => {
      const base = lineScene(plan)
      const baseItems = items(base.faces)

      it('is the building as it always was where the plan has no items and no trees', () => {
        expect(writeLineScene(lineSceneAt(plain, elevation(100)))).toBe(writeLineScene(lineScene(plain)))
      })

      it('gives the full shape of every item at 1:20, as the line scene makes it, and nothing else changed', () => {
        const scene = lineSceneAt(plan, elevation(20))
        expect(withoutTrees(scene.faces)).toEqual(base.faces)
      })

      for (const [scale, level] of [[100, 'coarse'], [200, 'coarse'], [50, 'medium']] as const) {
        it(`draws every item ${level} at 1:${scale}, each outline within 0.2 mm on paper of its full shape's, in plan and both elevations`, () => {
          const drawn = items(lineSceneAt(plan, elevation(scale)).faces)
          expect([...drawn.keys()]).toEqual([...baseItems.keys()])
          let fewer = 0
          for (const [part, faces] of drawn) {
            if (faces.length < baseItems.get(part)!.length) fewer++
            for (const [view, axes] of Object.entries(VIEWS)) {
              const away = apart(outlineOf(faces, axes), outlineOf(baseItems.get(part)!, axes), 4)
              expect(away / scale, `${part} ${view} at 1:${scale}`).toBeLessThanOrEqual(0.2)
            }
          }
          // The round things (plants, stools) shed sides, and the stacked parts of a box merge.
          if (level === 'coarse') expect(fewer).toBeGreaterThan(0)
        })
      }

      it('draws every item at 1:100 in a plan as its plan symbol: right from above, and fewer faces than for an elevation', () => {
        const symbols = items(lineSceneAt(plan, { kind: 'plan', scale: 100 }).faces)
        const sides = items(lineSceneAt(plan, elevation(100)).faces)
        let fewer = 0
        for (const [part, faces] of symbols) {
          const away = apart(outlineOf(faces, VIEWS.plan), outlineOf(baseItems.get(part)!, VIEWS.plan), 4)
          expect(away / 100, `${part} in plan`).toBeLessThanOrEqual(0.2)
          expect(faces.length, part).toBeLessThanOrEqual(sides.get(part)!.length)
          if (faces.length < sides.get(part)!.length) fewer++
        }
        expect(fewer).toBeGreaterThan(0)
      })

      it('leaves the building itself exactly as the line scene makes it', () => {
        const rest = (faces: readonly LineFace[]): LineFace[] => faces.filter((face) => !['item', 'tree'].includes(face.part.split('/')[1]!))
        expect(rest(lineSceneAt(plan, elevation(100)).faces)).toEqual(rest(base.faces))
      })

      it('is the same bytes every time', () => {
        expect(writeLineScene(lineSceneAt(plan, elevation(100)))).toBe(writeLineScene(lineSceneAt(plan, elevation(100))))
      })

      it('gives an item a plan cut passes through its full shape, and the rest the level', () => {
        const cut = { point: [0, 0, 0.8], toward: [0, 0, -1] } as const
        const drawn = items(lineSceneAt(plan, { kind: 'plan', scale: 100, cut }).faces)
        let cutOnes = 0
        let others = 0
        for (const [part, faces] of baseItems) {
          const zs = faces.flatMap((face) => face.rings[0]!.map((p) => p[2]))
          const through = Math.min(...zs) < 0.8e6 && Math.max(...zs) > 0.8e6
          if (through) {
            cutOnes++
            expect(drawn.get(part), part).toEqual(faces)
          } else if (JSON.stringify(drawn.get(part)) !== JSON.stringify(faces)) others++
        }
        expect(cutOnes, 'items the cut passes through').toBeGreaterThan(0)
        expect(others, 'items the cut misses, drawn coarse').toBeGreaterThan(0)
      })

      it('gives a perspective each item by its distance from the eye: fine near, coarse far', () => {
        const parts = [...baseItems.keys()]
        const near = base.faces.find((face) => face.part === parts[0])!.rings[0]![0]!
        const eye = [near[0] / 1e6, near[1] / 1e6, 1.6] as const
        const drawing: Drawing = { kind: 'perspective', scale: null, eye }
        const drawn = items(lineSceneAt(plan, drawing).faces)
        let fine = 0
        let proxied = 0
        for (const [part, faces] of baseItems) {
          const box = boxOf({ blocks: [{ outline: faces.flatMap((f) => f.rings[0]!.map((p) => [p[0] / 1e6, p[1] / 1e6] as const)), bottom: Math.min(...faces.flatMap((f) => f.rings[0]!.map((p) => p[2]))) / 1e6, top: Math.max(...faces.flatMap((f) => f.rings[0]!.map((p) => p[2]))) / 1e6 }] })
          const distance = Math.hypot(Math.max(box.low[0] - eye[0], 0, eye[0] - box.high[0]), Math.max(box.low[1] - eye[1], 0, eye[1] - box.high[1]), Math.max(box.low[2] - eye[2], 0, eye[2] - box.high[2]))
          if (distance <= 4) expect(drawn.get(part), `${part} at ${distance.toFixed(1)} m`).toEqual(faces)
          if (JSON.stringify(drawn.get(part)) === JSON.stringify(faces)) fine++
          else proxied++
        }
        expect(fine).toBeGreaterThan(0)
        expect(proxied).toBeGreaterThan(0)
      })

      it('draws the four trees as parts of their own at every level, no more faces the smaller the scale', () => {
        const count = (scale: number): number => {
          const drawn = trees(lineSceneAt(plan, elevation(scale)).faces)
          expect([...drawn.keys()]).toEqual(['site/tree/T1', 'site/tree/T2', 'site/tree/T3', 'site/tree/T4'])
          for (const faces of drawn.values()) {
            expect(new Set(faces.map((f) => f.kind))).toEqual(new Set(['tree']))
            expect(new Set(faces.map((f) => f.material))).toEqual(new Set(['trunk', 'planting']))
          }
          return faces(drawn)
        }
        const faces = (drawn: Map<string, LineFace[]>): number => [...drawn.values()].reduce((sum, f) => sum + f.length, 0)
        const [fine, medium, coarse] = [count(20), count(50), count(200)]
        expect(fine).toBeGreaterThanOrEqual(medium)
        expect(medium).toBeGreaterThanOrEqual(coarse)
      })

      it('holds only the floors asked for, with the site', () => {
        const first = plan.floors?.[0]?.id ?? 'ground'
        const scene = lineSceneAt(plan, elevation(100), { floors: [first] })
        for (const part of items(scene.faces).keys()) expect(part.startsWith(`${first}/`)).toBe(true)
        expect(trees(scene.faces).size).toBe(4)
      })
    })
  }

  it('draws a plan far from zero as it draws the same plan near it: the same faces, the scene moved', () => {
    const near = furnished(fixture('gable-house'))
    const far = shifted(near, 12_000, -7_500)
    const [a, b] = [lineSceneAt(near, elevation(100)), lineSceneAt(far, elevation(100))]
    expect(b.origin[0] - a.origin[0]).toBe(12_000)
    expect(b.origin[1] - a.origin[1]).toBe(-7_500)
    expect(trees(b.faces).size).toBe(4)
    expect(b.faces.map((f) => f.part)).toEqual(a.faces.map((f) => f.part))
    b.faces.forEach((face, i) => {
      face.rings.forEach((ring, r) => ring.forEach((p, k) => p.forEach((v, c) => expect(Math.abs(v - a.faces[i]!.rings[r]![k]![c]!), `${face.part}`).toBeLessThanOrEqual(2))))
    })
  })

  it('finds the level of an object from where it stands: a cut passes through, the eye is near, or neither', () => {
    const body: Body = { part: 'ground/item/x', kind: 'item', material: null, phase: 'new', blocks: [{ outline: [[0, 0], [1, 0], [1, 1], [0, 1]], bottom: 0, top: 2 }] }
    expect(levelOf(body, { kind: 'section', scale: 200, cut: { point: [0.5, 0.5, 0], toward: [0, 1, 0] } }).level).toBe('fine')
    expect(levelOf(body, { kind: 'section', scale: 200, cut: { point: [0.5, 5, 0], toward: [0, 1, 0] } }).level).toBe('coarse')
    expect(levelOf(body, { kind: 'perspective', scale: null, eye: [0.5, -3, 1.6] }).level).toBe('fine')
    expect(levelOf(body, { kind: 'perspective', scale: null, eye: [0.5, -10, 1.6] }).level).toBe('medium')
    expect(levelOf(body, { kind: 'perspective', scale: null, eye: [0.5, -30, 1.6] }).level).toBe('coarse')
  })
})

/** The plan moved by (dx, dy): its walls, items and site things. */
function shifted(plan: ReturnType<typeof furnished>, dx: number, dy: number): ReturnType<typeof furnished> {
  const move = (p: readonly [number, number]): [number, number] => [p[0] + dx, p[1] + dy]
  return {
    ...plan,
    walls: plan.walls.map((w) => ({ ...w, start: move(w.start), end: move(w.end), ...(w.arc === undefined ? {} : { arc: { ...w.arc, centre: move(w.arc.centre) } }) })),
    items: (plan.items ?? []).map((item) => ({ ...item, at: move(item.at) })),
    site: plan.site === undefined ? plan.site : { ...plan.site, things: (plan.site.things ?? []).map((t) => (t.at === undefined ? t : { ...t, at: move(t.at) })) },
  }
}
