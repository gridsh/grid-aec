/**
 * Labels on a view, each anchored to the part it names by id, placed for the least overlap by
 * simulated annealing (Christensen, Marks and Shieber, "An empirical study of algorithms for
 * point-feature label placement", ACM Transactions on Graphics 14(3), 1995), with a leader back
 * to its anchor when it stands off it. Labels are placed first; a figure then moves clear of them
 * along its line, or is left out.
 *
 * Each label may stand in one of eight places round its anchor, in the usual order of preference
 * (to the right and above first, below and to the left last), or in the same eight further off
 * with a leader. A placement's cost is the overlaps it leaves, counted by pair (two labels, a
 * label and an annotation already placed, a label and a part it does not name), and a little for
 * each step down the preference. Annealing starts every label in its first place, moves one label
 * at a time to a place picked at random, keeps a move that lowers the cost and one that raises it
 * with the chance `exp(-rise / temperature)`, and cools by a tenth after `20 n` tries or `5 n`
 * kept moves, `n` the labels, until a stage keeps none or fifty stages have run. The picks come
 * from a seeded generator: the same labels are placed the same way every time.
 */
import type { Point } from '../hatch'

/** A box on the view, metres: [left, bottom, right, top]. */
export type Box = readonly [number, number, number, number]

/** A label to place: what it names, the point it is anchored to and its size, metres. */
export interface LabelAsk {
  /** The id path of the part it names (`ground/room/kitchen`); its own box may overlap that part. */
  readonly id: string
  readonly anchor: Point
  readonly width: number
  readonly height: number
}

/** A label placed: its box, which place it took (0 the first), and its leader when it stands off. */
export interface PlacedLabel {
  readonly id: string
  readonly box: Box
  readonly place: number
  readonly leader: readonly [Point, Point] | null
}

export interface LabelOptions {
  /** Boxes already on the view a label keeps off: annotations, chains, level marks. */
  readonly obstacles?: readonly Box[]
  /** Parts' boxes by id: a label keeps off every part but its own. */
  readonly parts?: ReadonlyMap<string, Box>
  /** The gap between a label and its anchor, and the further gap of a label on a leader, metres. */
  readonly gap: number
  readonly leader: number
  /** The generator's seed; 1 by default. */
  readonly seed?: number
}

/** The eight places round an anchor, in order of preference: x and y of the box's corner nearest the anchor, as shares of its size. */
const PLACES: readonly (readonly [number, number])[] = [
  [0, 0], // right, above
  [-1, 0], // left, above
  [0, -1], // right, below
  [-1, -1], // left, below
  [-0.5, 0], // above
  [-0.5, -1], // below
  [0, -0.5], // right
  [-1, -0.5], // left
]

/** The cost of a step down the preference, against one overlap's. */
const PREFERENCE = 0.01
/** A leader's cost, against one overlap's: a label stands on one only when it must. */
const LEADER = 0.3

const overlaps = (a: Box, b: Box): boolean => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]

/** A label's box at a place: `place` 0 to 7 next to its anchor, 8 to 15 the same off it on a leader. */
function boxAt(label: LabelAsk, place: number, options: LabelOptions): Box {
  const [sx, sy] = PLACES[place % PLACES.length]!
  const off = options.gap + (place >= PLACES.length ? options.leader : 0)
  const dx = sx === 0 ? off : sx === -1 ? -off : 0
  const dy = sy === 0 ? off : sy === -1 ? -off : 0
  const x0 = label.anchor[0] + dx + sx * label.width
  const y0 = label.anchor[1] + dy + sy * label.height
  return [x0, y0, x0 + label.width, y0 + label.height]
}

/** The leader from the anchor to the nearest point of the box. */
function leaderOf(anchor: Point, box: Box): readonly [Point, Point] {
  const x = Math.min(Math.max(anchor[0], box[0]), box[2])
  const y = Math.min(Math.max(anchor[1], box[1]), box[3])
  return [anchor, [x, y]]
}

/** A seeded generator, `mulberry32`: the same seed gives the same picks. */
function random(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Places labels for the least overlap; see the file's head. */
export function placeLabels(labels: readonly LabelAsk[], options: LabelOptions): { readonly placed: readonly PlacedLabel[]; readonly overlaps: number } {
  const n = labels.length
  const count = PLACES.length * 2
  const boxes = labels.map((label) => Array.from({ length: count }, (_, p) => boxAt(label, p, options)))
  // What each place costs alone: the obstacles and other parts it covers, its preference and its leader.
  const alone = labels.map((label, i) =>
    boxes[i]!.map((b, p) => {
      let cost = (options.obstacles ?? []).filter((o) => overlaps(b, o)).length
      for (const [id, part] of options.parts ?? []) if (id !== label.id && overlaps(b, part)) cost++
      return cost + PREFERENCE * (p % PLACES.length) + (p >= PLACES.length ? LEADER : 0)
    })
  )
  const at = labels.map(() => 0)
  const clash = (i: number, p: number): number => {
    let c = 0
    for (let j = 0; j < n; j++) if (j !== i && overlaps(boxes[i]![p]!, boxes[j]![at[j]!]!)) c++
    return c
  }
  const next = random(options.seed ?? 1)
  let temperature = 1 / Math.log(3)
  for (let stage = 0; stage < 50 && n > 1; stage++) {
    let tries = 0
    let kept = 0
    while (tries < 20 * n && kept < 5 * n) {
      tries++
      const i = Math.floor(next() * n)
      const p = Math.floor(next() * count)
      if (p === at[i]) continue
      const rise = alone[i]![p]! + clash(i, p) - alone[i]![at[i]!]! - clash(i, at[i]!)
      if (rise <= 0 || next() < Math.exp(-rise / temperature)) {
        at[i] = p
        kept++
      }
    }
    if (kept === 0) break
    temperature *= 0.9
  }
  // A last pass downhill: each label to its cheapest place, the others where they stand.
  for (let i = 0; i < n; i++) {
    let best = at[i]!
    for (let p = 0; p < count; p++) if (alone[i]![p]! + clash(i, p) < alone[i]![best]! + clash(i, best) - 1e-12) best = p
    at[i] = best
  }
  const placed = labels.map((label, i) => {
    const box = boxes[i]![at[i]!]!
    return { id: label.id, box, place: at[i]!, leader: at[i]! >= PLACES.length ? leaderOf(label.anchor, box) : null }
  })
  let left = 0
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) if (overlaps(placed[i]!.box, placed[j]!.box)) left++
    left += (options.obstacles ?? []).filter((o) => overlaps(placed[i]!.box, o)).length
  }
  return { placed, overlaps: left }
}

/** A figure on a view: its part, its box, and how far it may slide across to stand clear, metres. */
export interface FigureBox {
  readonly part: string
  readonly box: Box
  readonly slide: number
}

/**
 * Figures after the labels: each that touches a label (or comes within `clear` of one) or a
 * figure kept before it slides across by the least it must, within its slide; one that cannot is
 * left out. Each kept figure says how far it moved.
 */
export function yieldFigures(figures: readonly FigureBox[], labels: readonly Box[], clear: number): { readonly kept: readonly (FigureBox & { readonly moved: number })[]; readonly dropped: readonly string[] } {
  const grown = (b: Box): Box => [b[0] - clear, b[1] - clear, b[2] + clear, b[3] + clear]
  const taken: Box[] = labels.map(grown)
  const kept: (FigureBox & { moved: number })[] = []
  const dropped: string[] = []
  for (const figure of figures) {
    const at = (dx: number): Box => [figure.box[0] + dx, figure.box[1], figure.box[2] + dx, figure.box[3]]
    const free = (dx: number): boolean => !taken.some((t) => overlaps(at(dx), t))
    // The moves that bring its edge to a taken box's edge, nearest first.
    const moves = [0, ...taken.flatMap((t) => [t[2] - figure.box[0], t[0] - figure.box[2]])].filter((dx) => Math.abs(dx) <= figure.slide).sort((a, b) => Math.abs(a) - Math.abs(b) || a - b)
    const dx = moves.find(free)
    if (dx === undefined) {
      dropped.push(figure.part)
      continue
    }
    kept.push({ ...figure, box: at(dx), moved: dx + 0 })
    taken.push(at(dx))
  }
  return { kept, dropped }
}
