/**
 * What a 3D drawing should show, found on its own by casting rays through the building's faces in
 * metres, as the building's scene makes and winds them: from the eye through a point of the
 * drawing, the first face the ray meets looking at it is the one seen there; from that point
 * toward the sun, any face the ray meets puts it in shadow, and a face that looks away from the
 * sun is in shade. Nothing of the drawing's own visibility, cutting, laying or clipping is used,
 * so a drawing that shows the wrong face, or lays a fill on a face turned the wrong way,
 * disagrees with it.
 */
import type { Point, Region } from '../../hatch'
import type { MetreFace, P3 } from '../../lay'
import type { Drawing3D } from '..'

type V = readonly [number, number, number]
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

interface Prepared {
  readonly face: MetreFace
  readonly n: V
  readonly level: number
  readonly drop: number
  readonly rings: readonly (readonly (readonly [number, number])[])[]
  readonly box: readonly [number, number, number, number, number, number]
}

function prepare(faces: readonly MetreFace[]): Prepared[] {
  const out: Prepared[] = []
  for (const face of faces) {
    const ring = face.rings[0]!
    let n: [number, number, number] = [0, 0, 0]
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i]!
      const q = ring[(i + 1) % ring.length]!
      n = [n[0] + (p[1] - q[1]) * (p[2] + q[2]), n[1] + (p[2] - q[2]) * (p[0] + q[0]), n[2] + (p[0] - q[0]) * (p[1] + q[1])]
    }
    const size = Math.hypot(...n)
    if (size < 1e-12) continue
    const unit: V = [n[0] / size, n[1] / size, n[2] / size]
    const drop = [0, 1, 2].reduce((m, a) => (Math.abs(unit[a]!) > Math.abs(unit[m]!) ? a : m), 0)
    const [a, b] = [0, 1, 2].filter((v) => v !== drop) as [number, number]
    const all = face.rings.flat()
    out.push({
      face,
      n: unit,
      level: dot(unit, ring[0]!),
      drop,
      rings: face.rings.map((r) => r.map((p): [number, number] => [p[a]!, p[b]!])),
      box: [Math.min(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1])), Math.min(...all.map((p) => p[2])), Math.max(...all.map((p) => p[0])), Math.max(...all.map((p) => p[1])), Math.max(...all.map((p) => p[2]))],
    })
  }
  return out
}

/** Whether a point lies inside rings, even-odd. */
function inRings(rings: readonly (readonly (readonly [number, number])[])[], p: readonly [number, number]): boolean {
  let inside = false
  for (const ring of rings)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i]!
      const b = ring[j]!
      if (a[1] > p[1] !== b[1] > p[1] && p[0] < a[0] + ((p[1] - a[1]) * (b[0] - a[0])) / (b[1] - a[1])) inside = !inside
    }
  return inside
}

/** How far a point lies from a region's edges, and whether it lies inside it. */
export function placeIn(region: Region, p: Point): { readonly inside: boolean; readonly edge: number } {
  let edge = Infinity
  let inside = false
  for (const polygon of region) {
    if (inRings(polygon, p)) inside = !inside
    for (const ring of polygon)
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i]!
        const b = ring[(i + 1) % ring.length]!
        const dx = b[0] - a[0]
        const dy = b[1] - a[1]
        const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)))
        edge = Math.min(edge, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy))
      }
  }
  return { inside, edge }
}

/**
 * The nearest face a ray meets past `from`, with how far along it; glass lets the ray through.
 * The eye sees only the side a face looks to, as the building's scene winds it (`fronts`): from
 * above a cut, a wall's faces are seen, not the backs of its faces through the open cut.
 */
function firstHit(faces: readonly Prepared[], o: V, d: V, from: number, keep: (p: V) => boolean, fronts = false): { readonly face: Prepared; readonly t: number } | null {
  let best: { face: Prepared; t: number } | null = null
  for (const f of faces) {
    if (f.face.kind === 'glass') continue
    const along = dot(f.n, d)
    if (Math.abs(along) < 1e-12 || (fronts && along > 0)) continue
    const t = (f.level - dot(f.n, o)) / along
    if (!(t > from) || (best !== null && t >= best.t)) continue
    const h: V = [o[0] + t * d[0], o[1] + t * d[1], o[2] + t * d[2]]
    const slack = 1e-9
    if (h[0] < f.box[0] - slack || h[1] < f.box[1] - slack || h[2] < f.box[2] - slack || h[0] > f.box[3] + slack || h[1] > f.box[4] + slack || h[2] > f.box[5] + slack) continue
    const [a, b] = [0, 1, 2].filter((v) => v !== f.drop) as [number, number]
    if (!inRings(f.rings, [h[a]!, h[b]!]) || !keep(h)) continue
    best = { face: f, t }
  }
  return best
}

/** How far along a ray the eye first meets a face it looks at, or null when it meets none. */
export function firstSeen(faces: readonly MetreFace[], o: V, d: V): number | null {
  return firstHit(prepare(faces), o, d, 0, () => true, true)?.t ?? null
}

/** How the drawing's points are seen: the eye's ray through a point of the drawing. */
export type Rays = (q: Point) => { readonly o: V; readonly d: V }

/** A parallel drawing's rays, from its own map of the plan onto the drawing, which is affine: looking down. */
export function parallelRays(drawing: Drawing3D): Rays {
  const at = (p: P3) => drawing.toDrawing(p)!
  const o0 = at([0, 0, 0])
  const cols = [at([1, 0, 0]), at([0, 1, 0]), at([0, 0, 1])].map((p) => [p[0] - o0[0], p[1] - o0[1]] as const)
  const r0: V = [cols[0]![0], cols[1]![0], cols[2]![0]]
  const r1: V = [cols[0]![1], cols[1]![1], cols[2]![1]]
  let d = cross(r0, r1)
  if (d[2] > 0) d = [-d[0], -d[1], -d[2]]
  const length = Math.hypot(...d)
  d = [d[0] / length, d[1] / length, d[2] / length]
  // A point mapped onto q: the least solution of the two rows, then stood back along the ray.
  const g = [dot(r0, r0), dot(r0, r1), dot(r1, r1)] as const
  const det = g[0] * g[2] - g[1] * g[1]
  return (q) => {
    const x = q[0] - o0[0]
    const y = q[1] - o0[1]
    const a = (g[2] * x - g[1] * y) / det
    const b = (g[0] * y - g[1] * x) / det
    const p: V = [a * r0[0] + b * r1[0], a * r0[1] + b * r1[1], a * r0[2] + b * r1[2]]
    return { o: [p[0] - 1000 * d[0], p[1] - 1000 * d[1], p[2] - 1000 * d[2]], d }
  }
}

/** One point of the drawing checked: what the drawing shows there, against what the rays find. */
export interface Checked {
  readonly at: Point
  readonly drawn: { readonly part: string; readonly dark: boolean; readonly depth: number }
  readonly truth: { readonly part: string; readonly dark: boolean; readonly t: number }
}

/**
 * The drawing checked on a grid of points over what it shows: at each point at least `margin`
 * from every edge of what it shows and of its shadows, the face it shows and whether it is dark
 * there, against the face the eye's ray meets first and whether the sun reaches it. `faces` are
 * the building as drawn, in metres from the drawing's origin, with `keep` for what a cut keeps.
 */
export function checkDrawing(drawing: Drawing3D, faces: readonly MetreFace[], rays: Rays, sun: V, keep: (p: V) => boolean, margin: number, across = 90): Checked[] {
  const prepared = prepare(faces)
  const opaque = drawing.faces.map((f, i) => ({ f, i })).filter(({ f }) => f.kind !== 'glass' && f.kind !== 'figure')
  const all = opaque.flatMap(({ i }) => drawing.shown[i]!.flat(2))
  const x0 = Math.min(...all.map((p) => p[0]))
  const x1 = Math.max(...all.map((p) => p[0]))
  const y0 = Math.min(...all.map((p) => p[1]))
  const y1 = Math.max(...all.map((p) => p[1]))
  const dark = drawing.fills.filter((f) => (f.kind === 'shadow' || f.kind === 'shade') && f.face !== null)
  const out: Checked[] = []
  for (let r = 0; r <= across; r++)
    for (let c = 0; c <= across; c++) {
      const q: Point = [x0 + ((x1 - x0) * (c + 0.5)) / (across + 1), y0 + ((y1 - y0) * (r + 0.5)) / (across + 1)]
      const near = opaque.map(({ f, i }) => ({ f, i, place: placeIn(drawing.shown[i]!, q) }))
      if (near.some((n) => n.place.edge < margin)) continue
      const shown = near.filter((n) => n.place.inside)
      if (shown.length !== 1) {
        if (shown.length > 1) out.push({ at: q, drawn: { part: shown.map((s) => s.f.part).join(' + '), dark: false, depth: NaN }, truth: { part: '', dark: false, t: NaN } })
        continue
      }
      const { f, i } = shown[0]!
      const fills = dark.filter((d) => d.face === i).map((d) => placeIn(d.region, q))
      if (fills.some((p) => p.edge < margin)) continue
      const { o, d } = rays(q)
      const hit = firstHit(prepared, o, d, 0, keep, true)
      if (hit === null) continue
      const h: V = [o[0] + hit.t * d[0], o[1] + hit.t * d[1], o[2] + hit.t * d[2]]
      const lit = dot(hit.face.n, sun) > 1e-9
      const lift: V = [h[0] + 1e-6 * hit.face.n[0], h[1] + 1e-6 * hit.face.n[1], h[2] + 1e-6 * hit.face.n[2]]
      const blocked = lit && firstHit(prepared, lift, sun, 1e-6, keep) !== null
      out.push({
        at: q,
        drawn: { part: f.part, dark: fills.some((p) => p.inside), depth: f.plane[0] * q[0] + f.plane[1] * q[1] + f.plane[2] },
        truth: { part: hit.face.face.part, dark: !lit || blocked, t: hit.t },
      })
    }
  return out
}
