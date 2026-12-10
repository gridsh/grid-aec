/**
 * A scale figure's body (LIN-3): a skeleton of joints sized as shares of stature, put in a pose,
 * and dressed in tapered capsules, clothing and carried things, all as convex pieces in space.
 *
 * The body's own frame: x to the figure's right hand, y the way it faces, z up, metres, the
 * origin on the floor between its feet (for a seated figure, under its hips). A capsule is the
 * hull of two balls, so it tapers when their radii differ; a piece of clothing or a thing is the
 * hull of balls and points. Seen from any side, a hull of balls is drawn as the hull of their
 * discs, so a figure can be drawn from the front, the side, the back or above with one model.
 *
 * Segment lengths follow Drillis and Contini (1966); a walk follows the joint angles of the gait
 * cycle as D. A. Winter gives them ("The Biomechanics and Motor Control of Human Gait", 1991),
 * simplified. Every angle is in degrees and worked out with the recipe language's own sine and
 * cosine, and lengths with square roots only, so a figure comes out the same on every system.
 * Nothing here is traced from a drawing of a person: every point follows from the proportions.
 */
import { cosDeg, sinDeg } from '../recipes/maths'
import { SEGMENTS } from './sizes'

export type V3 = readonly [number, number, number]

/** A ball: centre and radius, metres. */
export interface Ball {
  readonly c: V3
  readonly r: number
}

/** A convex piece: the hull of its balls and points. */
export interface Hull {
  readonly balls: readonly Ball[]
  readonly points: readonly V3[]
}

/** A rim in space, a wheel's: its centre, two unit axes in its plane, its radius and its tube's. */
export interface Rim {
  readonly centre: V3
  readonly u: V3
  readonly v: V3
  readonly radius: number
  readonly tube: number
}

/** A figure's pieces: its body's capsules, its clothes, and the things it carries. */
export interface Pieces {
  readonly body: readonly Hull[]
  readonly clothes: readonly Hull[]
  readonly things: readonly Hull[]
  readonly rims: readonly Rim[]
}

/** The proportions a skeleton is made from: a stature in metres, then shares of it. */
export interface Proportions {
  readonly stature: number
  readonly eye: number
  readonly shoulder: number
  readonly hip: number
  readonly knee: number
  /** Shoulder width seen from the front. */
  readonly breadth: number
  /** Girth, 1 for an average build: widens the torso and the limbs, never the stature. */
  readonly build: number
  /** The head's height. */
  readonly head: number
}

/** What a pose is made from. */
export interface PoseValues {
  /** stand, walk, sit, lean, reach, talk, climb, push, wheelchair, or ride (a bicycle). */
  readonly act: string
  /** Where in a stride or a turn of the pedals, 0 to 1. */
  readonly phase: number
  /** Which leg carries the weight standing, -1 the left to 1 the right. */
  readonly weight: number
  /** Degrees the trunk leans forward beyond the pose's own: an older person's stoop. */
  readonly stoop: number
  /** A seat's top, metres, for a seated figure. */
  readonly seat: number
  /** A stair's riser and going, metres, for a figure climbing. */
  readonly rise: number
  readonly going: number
  /** Which hand does something of its own: 1 the right, -1 the left. */
  readonly hand: 1 | -1
  /** What that hand holds, which bends its arm: a phone, a cup, an umbrella, a suitcase's handle, a stick. */
  readonly holding: string
}

type Pair<T> = readonly [T, T]

/** A posed skeleton: every joint, the left first in each pair. */
export interface Joints {
  readonly stature: number
  readonly build: number
  readonly crown: V3
  readonly cranium: Ball
  readonly jaw: Ball
  readonly neck: readonly [Ball, Ball]
  readonly girdle: Pair<Ball>
  readonly chest: Pair<Ball>
  readonly waist: Pair<Ball>
  readonly hips: Pair<Ball>
  readonly shoulder: Pair<V3>
  readonly elbow: Pair<V3>
  readonly wrist: Pair<V3>
  readonly hand: Pair<V3>
  readonly hip: Pair<V3>
  readonly knee: Pair<V3>
  readonly ankle: Pair<V3>
  /** The floor under each foot: where its sole is. */
  readonly sole: Pair<number>
  /** Radii, metres. */
  readonly r: {
    readonly upperArm: number
    readonly elbow: number
    readonly wrist: number
    readonly handTip: number
    readonly thigh: number
    readonly knee: number
    readonly calf: number
    readonly ankle: number
    readonly heel: number
    readonly toe: number
  }
  /** What the pose holds on to: a wheelchair, a pram's handle or a bicycle, for the things to be drawn to. */
  readonly holds: Holds
}

/** What a pose is held by. */
export type Holds =
  | { readonly kind: 'none' }
  | { readonly kind: 'wheelchair'; readonly seat: number }
  | { readonly kind: 'pram'; readonly handle: V3 }
  | { readonly kind: 'bicycle'; readonly size: number; readonly crank: number }

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const len = (a: V3): number => Math.sqrt(dot(a, a))
const unit = (a: V3): V3 => {
  const l = len(a)
  return l > 0 ? mul(a, 1 / l) : [0, 0, -1]
}
const lerp = (a: V3, b: V3, t: number): V3 => add(a, mul(sub(b, a), t))
const ball = (c: V3, r: number): Ball => ({ c, r })

/** A limb's direction: `forward` degrees from straight down toward the front, `out` degrees away from the body. */
function limbDir(side: number, forward: number, out: number): V3 {
  const co = cosDeg(out)
  return [side * sinDeg(out), sinDeg(forward) * co, -cosDeg(forward) * co]
}

/**
 * The middle joint of a limb reaching from `root` toward `target`, `a` and `b` long, bent toward
 * `hint`, and where its end gets to: the target, or as near as the limb's length allows. Two
 * circles meeting, with square roots only.
 */
export function reach(root: V3, target: V3, a: number, b: number, hint: V3): { readonly middle: V3; readonly end: V3 } {
  const d = sub(target, root)
  const l = len(d)
  const u = unit(d)
  if (l >= a + b) return { middle: add(root, mul(u, a)), end: add(root, mul(u, a + b)) }
  const near = Math.abs(a - b)
  const span = l > near ? l : near
  const x = (a * a - b * b + span * span) / (2 * span)
  const h = Math.sqrt(Math.max(0, a * a - x * x))
  let p = sub(hint, mul(u, dot(hint, u)))
  p = len(p) > 0 ? unit(p) : [0, 1, 0]
  const middle = add(add(root, mul(u, x)), mul(p, h))
  return { middle, end: l > near ? target : add(middle, mul(unit(sub(target, middle)), b)) }
}

/** Turns `q` about the x axis through `pivot`, `deg` degrees, its top toward the front. */
function pitch(q: V3, pivot: V3, deg: number): V3 {
  const c = cosDeg(deg)
  const s = sinDeg(deg)
  const dy = q[1] - pivot[1]
  const dz = q[2] - pivot[2]
  return [q[0], pivot[1] + dy * c + dz * s, pivot[2] - dy * s + dz * c]
}

/** A limb by angles: `forward` and `out` for its upper part, `bend` for the lower part's turn from it. */
interface Swing {
  readonly forward: number
  readonly out: number
  readonly bend: number
}

/** A limb by where its end goes, bent toward `hint`. */
interface Target {
  readonly to: V3
  readonly hint: V3
}

type Limb = Swing | Target

interface PoseLayout {
  readonly lean: number
  readonly nod: number
  readonly arms: Pair<Limb>
  readonly legs: Pair<Limb>
  /** Where the hips rest, metres up, for a seated figure; null standing. */
  readonly seat: number | null
  /** How far the hips stand forward of the origin, metres. */
  readonly hipsAt: number
  /** For a climb: the raised leg, which reaches the next tread once the other stands on the floor. */
  readonly step: { readonly side: 0 | 1; readonly to: V3 } | null
  readonly holds: Holds
}

const isTarget = (limb: Limb): limb is Target => 'to' in limb

/**
 * A manual wheelchair, metres: its seat's height, its rear axle, wheel, tyre and castor, and its
 * footrest, drawn so that with its user it covers about 0.70 by 1.20 m on plan, the size the
 * figure table gives a wheelchair user. The axle stands a wheel and a tyre above the floor, so
 * the tyre's underside is on it. Grid's own drawing sizes.
 */
export const WHEELCHAIR = { seat: 0.47, axle: [0.3, -0.12, 0.322] as V3, wheel: 0.3, tyre: 0.022, castor: 0.07, castorTyre: 0.02, castorAt: 0.46, footrest: 0.12, footAt: 0.54, back: -0.44 } as const
/** A bicycle for a 1.75 m rider, metres: its wheels, its bottom bracket, saddle and bars. Scaled to the rider. */
export const BICYCLE = { wheel: 0.34, rear: -0.42, front: 0.62, bracket: 0.29, crank: 0.17, saddle: [-0.17, 0.97] as const, bars: [0.46, 1.04] as const } as const

/** How the hand that holds something holds it, standing or walking: a phone before the face, a cup or an umbrella before the chest, a handle or a stick at the side. */
const HOLDING: Readonly<Record<string, Swing>> = {
  phone: { forward: 22, out: 16, bend: 108 },
  cup: { forward: 14, out: 10, bend: 78 },
  umbrella: { forward: 24, out: 14, bend: 66 },
  suitcase: { forward: 8, out: 12, bend: 4 },
  stick: { forward: 12, out: 9, bend: 22 },
}

/** The pose's layout, with the arm that holds something bent to hold it. */
function poseLayout(v: PoseValues, H: number, thigh: number): PoseLayout {
  const layout = basePose(v, H, thigh)
  const arm = HOLDING[v.holding]
  if (!arm || !['stand', 'walk', 'climb', 'talk'].includes(v.act)) return layout
  return { ...layout, arms: v.hand === 1 ? [layout.arms[0], arm] : [arm, layout.arms[1]] }
}

/** The pose's own layout: its angles, or where its hands and feet go, from the values and the skeleton's sizes. */
function basePose(v: PoseValues, H: number, thigh: number): PoseLayout {
  const none: Holds = { kind: 'none' }
  const hand = v.hand
  const right = hand === 1 ? 1 : 0
  const s = sinDeg(360 * v.phase)
  const c = cosDeg(360 * v.phase)
  const hang: Swing = { forward: 4, out: 7, bend: 12 }
  const standing = (): PoseLayout => {
    const w = Math.max(-1, Math.min(1, v.weight))
    const bearing: Swing = { forward: -1, out: 2, bend: 2 }
    const free: Swing = { forward: 5 + 3 * Math.abs(w), out: 5, bend: 8 + 8 * Math.abs(w) }
    return { lean: 1 + v.stoop, nod: 0, arms: [hang, hang], legs: w >= 0 ? [free, bearing] : [bearing, free], seat: null, hipsAt: 0, step: null, holds: none }
  }
  const walkLegs = (): Pair<Swing> => {
    const leg = (sn: number, cs: number): Swing => ({ forward: 5 + 20 * sn, out: 2, bend: 5 + 25 * Math.max(0, -sn) + 45 * Math.max(0, cs) * (1 - Math.abs(sn)) })
    return [leg(s, c), leg(-s, -c)]
  }
  const withArm = (layout: PoseLayout, arm: Swing): PoseLayout => ({ ...layout, arms: right ? [layout.arms[0], arm] : [arm, layout.arms[1]] })
  switch (v.act) {
    case 'talk':
      return { ...withArm(standing(), { forward: 30, out: 12, bend: 80 }), nod: -4 }
    case 'reach':
      return { ...withArm(standing(), { forward: 115, out: 10, bend: 15 }), lean: 4 + v.stoop }
    case 'walk': {
      const arm = (sn: number): Swing => ({ forward: -16 * sn, out: 7, bend: 15 + 12 * Math.max(0, sn) })
      return { lean: 4 + v.stoop, nod: 0, arms: [arm(-s), arm(s)], legs: walkLegs(), seat: null, hipsAt: 0, step: null, holds: none }
    }
    case 'climb': {
      const raised = right as 0 | 1
      const stance: Swing = { forward: -4, out: 2, bend: 6 }
      const legs: Pair<Swing> = [stance, stance]
      return {
        lean: 9 + v.stoop,
        nod: 6,
        arms: [{ forward: raised ? 14 : -12, out: 7, bend: 20 }, { forward: raised ? -12 : 14, out: 7, bend: 20 }],
        legs,
        seat: null,
        hipsAt: 0,
        step: { side: raised, to: [0, v.going, v.rise] },
        holds: none,
      }
    }
    case 'push': {
      const handle: V3 = [0, 0.42 * (H / 1.7), 0.98 * (H / 1.7)]
      const grip = (side: number): Target => ({ to: [side * 0.2 * (H / 1.7), handle[1], handle[2]], hint: [side, -0.4, -1] })
      return { lean: 8 + v.stoop, nod: 0, arms: [grip(-1), grip(1)], legs: walkLegs(), seat: null, hipsAt: 0, step: null, holds: { kind: 'pram', handle } }
    }
    case 'lean':
      return {
        lean: 14 + v.stoop,
        nod: -6,
        arms: [{ forward: 38, out: 16, bend: 52 }, { forward: 38, out: 16, bend: 52 }],
        legs: [{ forward: -3, out: 4, bend: 2 }, { forward: 6, out: 1, bend: 10 }],
        seat: null,
        hipsAt: 0,
        step: null,
        holds: none,
      }
    case 'sit': {
      const reachOut = thigh * 0.95 + 0.06 * H
      const foot = (side: number): Target => ({ to: [side * 0.06 * H, reachOut, SEGMENTS.ankle * H], hint: [0, 1, 0.5] })
      return { lean: -6 + v.stoop, nod: 4, arms: [{ forward: 30, out: 10, bend: 62 }, { forward: 30, out: 10, bend: 62 }], legs: [foot(-1), foot(1)], seat: v.seat, hipsAt: 0, step: null, holds: none }
    }
    case 'wheelchair': {
      const seat = WHEELCHAIR.seat
      const foot = (side: number): Target => ({ to: [side * 0.07 * H, WHEELCHAIR.footAt, WHEELCHAIR.footrest + SEGMENTS.ankle * H], hint: [0, 1, 0.6] })
      const rim = (side: number): Target => ({ to: [side * (WHEELCHAIR.axle[0] - 0.01), WHEELCHAIR.axle[1] + 0.04, WHEELCHAIR.axle[2] + WHEELCHAIR.wheel * 0.92], hint: [side * 0.5, -1, 0] })
      return { lean: -4 + v.stoop, nod: 6, arms: [rim(-1), rim(1)], legs: [foot(-1), foot(1)], seat, hipsAt: -0.06, step: null, holds: { kind: 'wheelchair', seat } }
    }
    case 'ride': {
      const k = H / 1.75
      const crank = 360 * v.phase
      const pedal = (side: number, deg: number): Target => ({
        to: [side * 0.1 * k, BICYCLE.crank * k * sinDeg(deg), (BICYCLE.bracket - BICYCLE.crank * cosDeg(deg)) * k + SEGMENTS.ankle * H],
        hint: [0, 1, 0.3],
      })
      const bar = (side: number): Target => ({ to: [side * 0.21 * k, BICYCLE.bars[0] * k, BICYCLE.bars[1] * k], hint: [side * 0.6, -0.3, -1] })
      return {
        lean: 26 + v.stoop,
        nod: -14,
        arms: [bar(-1), bar(1)],
        legs: [pedal(-1, crank), pedal(1, crank + 180)],
        seat: BICYCLE.saddle[1] * k,
        hipsAt: BICYCLE.saddle[0] * k,
        step: null,
        holds: { kind: 'bicycle', size: k, crank },
      }
    }
    default:
      return standing()
  }
}

/** Where a limb's middle and end joints go, by its angles or its target. */
function limbJoints(root: V3, limb: Limb, a: number, b: number, side: number, knee: boolean): { middle: V3; end: V3 } {
  if (isTarget(limb)) return reach(root, limb.to, a, b, limb.hint)
  const upper = limbDir(side, limb.forward, limb.out)
  const middle = add(root, mul(upper, a))
  const lower = limbDir(side, knee ? limb.forward - limb.bend : limb.forward + limb.bend, limb.out)
  return { middle, end: add(middle, mul(lower, b)) }
}

/** A skeleton in a pose, its soles on the floor (z = 0), or its hips on the seat. */
export function posed(p: Proportions, v: PoseValues): Joints {
  const H = p.stature
  const b = p.build
  const hd = p.head
  const rUpperArm = 0.026 * H * b
  const r = {
    upperArm: rUpperArm,
    elbow: 0.021 * H * b,
    wrist: 0.016 * H * b,
    handTip: 0.011 * H,
    thigh: 0.052 * H * b,
    knee: 0.032 * H * b,
    calf: 0.034 * H * b,
    ankle: 0.02 * H,
    heel: 0.02 * H,
    toe: 0.013 * H,
  }
  const zHip = (p.hip - 0.01) * H
  const zKnee = p.knee * H
  const zAnkle = SEGMENTS.ankle * H
  const thigh = zHip - zKnee
  const shank = zKnee - zAnkle
  const upperArm = SEGMENTS.upperArm * H
  const forearm = SEGMENTS.forearm * H
  const handLength = SEGMENTS.hand * H * 0.85
  const layout = poseLayout(v, H, thigh)

  // The hips: on the seat for a seated figure, else at their standing height.
  const hipZ = layout.seat === null ? zHip : layout.seat + 0.045 * H * b
  const lift = hipZ - zHip
  const xHip = 0.05 * H * b
  const hip: Pair<V3> = [
    [-xHip, layout.hipsAt, hipZ],
    [xHip, layout.hipsAt, hipZ],
  ]
  const pelvis: V3 = [0, layout.hipsAt, hipZ]

  // The upper body as it stands upright, lifted with the hips, then leaned about the pelvis.
  const up = (q: V3): V3 => pitch([q[0], q[1] + layout.hipsAt, q[2] + lift], pelvis, layout.lean)
  const zShoulder = (p.shoulder - 0.012) * H
  const xShoulder = (p.breadth / 2) * H - rUpperArm
  const zChin = (1 - hd) * H
  const rCranium = hd * 0.35 * H
  const rChest = 0.062 * H * b
  const rWaist = 0.055 * H * b
  const rHips = 0.062 * H * b
  const zWaist = ((p.shoulder + p.hip) / 2 - 0.02) * H
  const pair = (x: number, y: number, z: number, radius: number): Pair<Ball> => [ball(up([-x, y, z]), radius), ball(up([x, y, z]), radius)]
  const girdle = pair(xShoulder - 0.01 * H, -0.005 * H, zShoulder + 0.005 * H, 0.035 * H * b)
  const chest = pair(0.095 * H * b - rChest, 0.005 * H, (p.shoulder - 0.09) * H, rChest)
  const waist = pair(0.075 * H * b - rWaist, 0, zWaist, rWaist)
  const hips = pair(0.1 * H * b - rHips, -0.012 * H, (p.hip + 0.02) * H, rHips)
  const neckBase = up([0, -0.01 * H, (p.shoulder + 0.02) * H])
  const neckTop = up([0, 0, zChin + 0.02 * H])
  // The head nods about the top of the neck.
  const head = (q: V3): V3 => pitch(up(q), neckTop, layout.nod)
  const cranium = ball(head([0, -0.1 * rCranium, H - rCranium]), rCranium)
  const rJaw = rCranium * 0.55
  const jaw = ball(head([0, 0.35 * rCranium, zChin + rJaw]), rJaw)
  const crown = head([0, -0.1 * rCranium, H])
  const shoulder: Pair<V3> = [up([-xShoulder, 0, zShoulder]), up([xShoulder, 0, zShoulder])]

  const arms = [0, 1].map((i) => {
    const side = i === 0 ? -1 : 1
    const limb = layout.arms[i]!
    const j = limbJoints(shoulder[i]!, limb, upperArm, forearm, side, false)
    const along = unit(sub(j.end, j.middle))
    return { elbow: j.middle, wrist: j.end, hand: add(j.end, mul(along, handLength)) }
  })
  const legs = [0, 1].map((i) => {
    const side = i === 0 ? -1 : 1
    const j = limbJoints(hip[i]!, layout.legs[i]!, thigh, shank, side, true)
    return { knee: j.middle, ankle: j.end }
  })

  let joints: Joints = {
    stature: H,
    build: b,
    crown,
    cranium,
    jaw,
    neck: [ball(neckTop, 0.032 * H * b), ball(neckBase, 0.04 * H * b)],
    girdle,
    chest,
    waist,
    hips,
    shoulder,
    elbow: [arms[0]!.elbow, arms[1]!.elbow],
    wrist: [arms[0]!.wrist, arms[1]!.wrist],
    hand: [arms[0]!.hand, arms[1]!.hand],
    hip,
    knee: [legs[0]!.knee, legs[1]!.knee],
    ankle: [legs[0]!.ankle, legs[1]!.ankle],
    sole: [legs[0]!.ankle[2] - zAnkle, legs[1]!.ankle[2] - zAnkle],
    r,
    holds: layout.holds,
  }

  // Standing: the lower sole comes down to the floor. Seated, the hips rest on the seat and the
  // feet reach the floor or the footrest by themselves.
  if (layout.seat === null) {
    const low = Math.min(joints.sole[0], joints.sole[1])
    joints = shifted(joints, [0, 0, -low])
  }
  if (layout.step) {
    // The raised leg reaches the next tread up, the other standing on the floor.
    const i = layout.step.side
    const stance = joints.ankle[1 - i]!
    const target: V3 = [joints.hip[i]![0], stance[1] + layout.step.to[1], layout.step.to[2] + zAnkle]
    const j = reach(joints.hip[i]!, target, thigh, shank, [0, 1, 0.4])
    const knee = i === 0 ? ([j.middle, joints.knee[1]] as const) : ([joints.knee[0], j.middle] as const)
    const ankle = i === 0 ? ([j.end, joints.ankle[1]] as const) : ([joints.ankle[0], j.end] as const)
    const sole = i === 0 ? ([j.end[2] - zAnkle, joints.sole[1]] as const) : ([joints.sole[0], j.end[2] - zAnkle] as const)
    joints = { ...joints, knee, ankle, sole }
  }
  return joints
}

/** A posed skeleton moved by `d`. */
function shifted(j: Joints, d: V3): Joints {
  const m = (q: V3): V3 => add(q, d)
  const mb = (q: Ball): Ball => ball(m(q.c), q.r)
  const mp = (q: Pair<V3>): Pair<V3> => [m(q[0]), m(q[1])]
  const mbp = (q: Pair<Ball>): Pair<Ball> => [mb(q[0]), mb(q[1])]
  const holds: Holds = j.holds.kind === 'pram' ? { kind: 'pram', handle: m(j.holds.handle) } : j.holds
  return {
    ...j,
    crown: m(j.crown),
    cranium: mb(j.cranium),
    jaw: mb(j.jaw),
    neck: [mb(j.neck[0]), mb(j.neck[1])],
    girdle: mbp(j.girdle),
    chest: mbp(j.chest),
    waist: mbp(j.waist),
    hips: mbp(j.hips),
    shoulder: mp(j.shoulder),
    elbow: mp(j.elbow),
    wrist: mp(j.wrist),
    hand: mp(j.hand),
    hip: mp(j.hip),
    knee: mp(j.knee),
    ankle: mp(j.ankle),
    sole: [j.sole[0] + d[2], j.sole[1] + d[2]],
    holds,
  }
}

const hull = (balls: readonly Ball[], points: readonly V3[] = []): Hull => ({ balls, points })

/** The body's tapered capsules: head, neck, torso in two, and each limb in parts. */
export function bodyHulls(j: Joints): Hull[] {
  const out: Hull[] = []
  const H = j.stature
  out.push(hull([j.cranium, j.jaw]))
  out.push(hull([j.neck[0], j.neck[1]]))
  out.push(hull([...j.girdle, ...j.chest, ...j.waist]))
  out.push(hull([...j.waist, ...j.hips]))
  for (const i of [0, 1] as const) {
    out.push(hull([ball(j.shoulder[i], j.r.upperArm * 1.08), ball(j.elbow[i], j.r.elbow)]))
    out.push(hull([ball(j.elbow[i], j.r.elbow), ball(j.wrist[i], j.r.wrist)]))
    out.push(hull([ball(j.wrist[i], j.r.wrist * 1.05), ball(j.hand[i], j.r.handTip)]))
    out.push(hull([ball(j.hip[i], j.r.thigh), ball(j.knee[i], j.r.knee)]))
    const calf = lerp(j.knee[i], j.ankle[i], 0.3)
    out.push(hull([ball(j.knee[i], j.r.knee), ball(calf, j.r.calf), ball(j.ankle[i], j.r.ankle)]))
    out.push(footHull(j, i, H))
  }
  return out
}

/** A foot: a heel ball under the ankle and a smaller toe ball in front, both on its sole. */
function footHull(j: Joints, i: 0 | 1, H: number): Hull {
  const a = j.ankle[i]
  const sole = j.sole[i]
  const heel = ball([a[0], a[1] - 0.022 * H, sole + j.r.heel], j.r.heel)
  const toe = ball([a[0] * 1.05, a[1] + 0.105 * H, sole + j.r.toe], j.r.toe)
  return hull([ball(a, j.r.ankle), heel, toe])
}

/** Points round a level ellipse: `rx` across, `ry` front to back, at `z`. */
function ellipse(centre: V3, rx: number, ry: number, steps = 16): V3[] {
  const out: V3[] = []
  for (let k = 0; k < steps; k++) {
    const deg = (360 * k) / steps
    out.push([centre[0] + rx * cosDeg(deg), centre[1] + ry * sinDeg(deg), centre[2]])
  }
  return out
}

/** A hem round both legs: at `t` of the way down the thigh (0 to 1) or the shank (1 to 2), `flare` metres out. */
function hem(j: Joints, t: number, flare: number): V3[] {
  const at = (i: 0 | 1): V3 => (t <= 1 ? lerp(j.hip[i], j.knee[i], t) : lerp(j.knee[i], j.ankle[i], t - 1))
  const a = at(0)
  const b = at(1)
  const centre = lerp(a, b, 0.5)
  const rx = Math.abs(b[0] - a[0]) / 2 + j.r.thigh + flare
  const ry = Math.abs(b[1] - a[1]) / 2 + j.r.thigh + flare
  return ellipse([centre[0], centre[1], Math.min(a[2], b[2])], rx, ry)
}

const grown = (balls: readonly Ball[], by: number): Ball[] => balls.map((q) => ball(q.c, q.r + by))

/** The words clothing may be. */
export const CLOTHING = ['none', 'trousers', 'skirt', 'dress', 'coat', 'robe', 'headscarf', 'hat', 'hair'] as const
/** The things a figure may carry or use. */
export const THINGS = ['none', 'bag', 'backpack', 'phone', 'cup', 'umbrella', 'suitcase', 'stick', 'pram', 'bicycle', 'wheelchair'] as const

/** One piece of clothing over the body, as shapes with no colour or pattern. `length` is 0 to 1: a hem's or hair's. */
export function clothingHulls(j: Joints, kind: string, length: number): Hull[] {
  const H = j.stature
  const t = Math.max(0, Math.min(1, length))
  const sleeves = (by: number): Hull[] =>
    ([0, 1] as const).flatMap((i) => [
      hull([ball(j.shoulder[i], j.r.upperArm * 1.08 + by), ball(j.elbow[i], j.r.elbow + by)]),
      hull([ball(j.elbow[i], j.r.elbow + by), ball(j.wrist[i], j.r.wrist + by * 1.4)]),
    ])
  switch (kind) {
    case 'trousers':
      return ([0, 1] as const).flatMap((i) => [
        hull([ball(j.hip[i], j.r.thigh + 0.004 * H), ball(j.knee[i], j.r.knee + 0.007 * H)]),
        hull([ball(j.knee[i], j.r.knee + 0.007 * H), ball(lerp(j.knee[i], j.ankle[i], 0.92), j.r.calf + 0.004 * H)]),
      ])
    case 'skirt':
      return [hull(grown([...j.waist, ...j.hips], 0.006 * H), hem(j, 0.55 + 0.5 * t, 0.02 * H))]
    case 'dress':
      return [hull(grown([...j.chest, ...j.waist, ...j.hips], 0.006 * H), hem(j, 0.7 + 0.7 * t, 0.024 * H))]
    case 'coat':
      return [hull(grown([...j.girdle, ...j.chest, ...j.waist, ...j.hips], 0.01 * H), hem(j, 0.45 + 0.6 * t, 0.018 * H)), ...sleeves(0.008 * H)]
    case 'robe':
      return [hull(grown([...j.girdle, ...j.chest, ...j.waist, ...j.hips], 0.012 * H), hem(j, 1.55 + 0.35 * t, 0.03 * H)), ...sleeves(0.014 * H)]
    case 'headscarf': {
      const shoulders: V3 = lerp(j.girdle[0].c, j.girdle[1].c, 0.5)
      return [hull([ball(j.cranium.c, j.cranium.r + 0.008 * H), ball(j.jaw.c, j.jaw.r + 0.01 * H), ball(j.neck[1].c, j.neck[1].r + 0.012 * H)], ellipse([shoulders[0], shoulders[1] - 0.01 * H, shoulders[2] + 0.01 * H], 0.07 * H, 0.05 * H, 12))]
    }
    case 'hat': {
      // A crown over the top of the head, and a thin brim round it.
      const brim: V3 = [j.crown[0], j.crown[1], j.crown[2] - 0.045 * H]
      const crown = hull([ball(add(j.cranium.c, [0, 0, 0.012 * H]), j.cranium.r * 0.98)], ellipse(brim, j.cranium.r * 1.02, j.cranium.r * 1.08))
      return [crown, hull([], [...ellipse(brim, 0.08 * H, 0.09 * H), ...ellipse(add(brim, [0, 0, 0.005 * H]), 0.079 * H, 0.089 * H)])]
    }
    case 'hair': {
      const back = add(j.cranium.c, [0, -0.25 * j.cranium.r, 0.08 * j.cranium.r])
      const out = [hull([ball(back, j.cranium.r * 1.06)])]
      if (t > 0.35) {
        // Longer hair falls behind the neck, toward the shoulders.
        const fall = lerp(j.neck[0].c, j.neck[1].c, Math.min(1, (t - 0.35) * 2))
        out.push(hull([ball(back, j.cranium.r), ball(add(fall, [0, -0.03 * H, 0]), j.cranium.r * 0.75)]))
      }
      return out
    }
    default:
      return []
  }
}

/** A box's eight corners, `size` across, deep and high, its base's middle at `at`, turned with the body. */
function box(at: V3, size: V3): V3[] {
  const out: V3[] = []
  for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) for (const z of [0, 1]) out.push([at[0] + x * size[0], at[1] + y * size[1], at[2] + z * size[2]])
  return out
}

/**
 * A thing the figure carries or uses, drawn to its hands, its back or what its pose holds. What
 * reaches the floor (a stick's tip, a suitcase's or a pram's wheels, a wheelchair's or a bicycle's
 * tyres) has its underside at the floor, z = 0, never below the soles.
 */
export function thingPieces(j: Joints, thing: string, hand: 1 | -1): { hulls: Hull[]; rims: Rim[] } {
  const H = j.stature
  const k = Math.min(1, H / 1.7)
  const i = hand === 1 ? 1 : 0
  const wrist = j.wrist[i]
  const tip = j.hand[i]
  const rod = (a: V3, b: V3, radius: number): Hull => hull([ball(a, radius), ball(b, radius)])
  const side = (centre: V3, radius: number, tube: number): Rim => ({ centre, u: [0, 1, 0], v: [0, 0, 1], radius, tube })
  switch (thing) {
    case 'bag':
      return { hulls: [hull([], box([wrist[0] + 0.02 * hand * k, wrist[1], wrist[2] - 0.3 * k], [0.12 * k, 0.32 * k, 0.26 * k])), rod(wrist, [wrist[0], wrist[1], wrist[2] - 0.05 * k], 0.006)], rims: [] }
    case 'backpack': {
      const back = lerp(j.chest[0].c, j.chest[1].c, 0.5)
      return { hulls: [hull([], box([back[0], back[1] - j.chest[0].r - 0.07 * k, back[2] - 0.3 * k], [0.3 * k, 0.15 * k, 0.42 * k]))], rims: [] }
    }
    case 'phone':
      return { hulls: [hull([], box([tip[0], tip[1] + 0.01, tip[2] - 0.02], [0.012, 0.07, 0.14]))], rims: [] }
    case 'cup':
      return { hulls: [hull([ball(add(tip, [0, 0.02, 0.02]), 0.035), ball(add(tip, [0, 0.02, 0.08]), 0.04)])], rims: [] }
    case 'umbrella': {
      const top: V3 = add(wrist, [0, 0.05, 0.95 * k])
      return { hulls: [rod(wrist, top, 0.008), hull([ball(top, 0.01)], ellipse(add(top, [0, 0, -0.3 * k]), 0.5 * k, 0.5 * k))], rims: [] }
    }
    case 'suitcase': {
      const at: V3 = [wrist[0] + 0.06 * hand, wrist[1] + 0.05, 0]
      const height = Math.max(0.3, wrist[2] - 0.27)
      const wheel = 0.035
      const tyre = 0.012
      return { hulls: [hull([], box(at, [0.22, 0.4, height])), rod([at[0], at[1], height], [wrist[0], wrist[1], wrist[2]], 0.01)], rims: [side([at[0], at[1] - 0.15, wheel + tyre], wheel, tyre)] }
    }
    case 'stick': {
      // The tip's ball rests on the floor.
      const thick = 0.012
      const foot: V3 = [wrist[0] + 0.04 * hand, wrist[1] + 0.18, thick]
      return { hulls: [rod(add(wrist, [0, 0.02, 0.04]), foot, thick), rod(add(wrist, [0, -0.04, 0.04]), add(wrist, [0, 0.06, 0.04]), thick)], rims: [] }
    }
    case 'pram': {
      const handle = j.holds.kind === 'pram' ? j.holds.handle : add(lerp(j.hand[0], j.hand[1], 0.5), [0, 0, 0])
      const hy = handle[1]
      const body: Hull = hull([], [...box([0, hy + 0.65, 0.42], [0.46, 0.66, 0.3])])
      const hood: Hull = hull([ball([0, hy + 0.85, 0.72], 0.2)], box([0, hy + 0.85, 0.7], [0.44, 0.36, 0.02]))
      const bar = rod([-0.22, hy, handle[2]], [0.22, hy, handle[2]], 0.014)
      const arms = [rod([-0.21, hy, handle[2]], [-0.21, hy + 0.38, 0.6], 0.012), rod([0.21, hy, handle[2]], [0.21, hy + 0.38, 0.6], 0.012)]
      const wheel = 0.13
      const tyre = 0.018
      const axle = wheel + tyre
      const wheels = [-0.24, 0.24].flatMap((x) => [side([x, hy + 0.4, axle], wheel, tyre), side([x, hy + 0.95, axle], wheel, tyre)])
      const legs = [-0.21, 0.21].map((x) => rod([x, hy + 0.4, axle], [x, hy + 0.95, axle], 0.01))
      return { hulls: [body, hood, bar, ...arms, ...legs], rims: wheels }
    }
    case 'bicycle': {
      const s = j.holds.kind === 'bicycle' ? j.holds.size : H / 1.75
      const R = BICYCLE.wheel * s
      const tyre = 0.02
      const rear: V3 = [0, BICYCLE.rear * s, R + tyre]
      const front: V3 = [0, BICYCLE.front * s, R + tyre]
      const bracket: V3 = [0, 0, BICYCLE.bracket * s]
      const saddle: V3 = [0, BICYCLE.saddle[0] * s, BICYCLE.saddle[1] * s]
      const head: V3 = [0, (BICYCLE.bars[0] - 0.04) * s, (BICYCLE.bars[1] - 0.12) * s]
      const bars: V3 = [0, BICYCLE.bars[0] * s, BICYCLE.bars[1] * s]
      const tube = 0.014
      const frame = [rod(rear, bracket, tube), rod(bracket, saddle, tube), rod(saddle, head, tube), rod(bracket, head, tube * 1.2), rod(rear, lerp(saddle, bracket, 0.15), tube), rod(head, front, tube), rod(head, bars, tube)]
      const crank = j.holds.kind === 'bicycle' ? j.holds.crank : 0
      const pedal: V3 = [0, BICYCLE.crank * s * sinDeg(crank), (BICYCLE.bracket - BICYCLE.crank * cosDeg(crank)) * s]
      const seat = hull([ball(add(saddle, [0, -0.06, 0.02]), 0.03), ball(add(saddle, [0, 0.1, 0.01]), 0.02)])
      const bar = rod([-0.22 * s, bars[1], bars[2]], [0.22 * s, bars[1], bars[2]], 0.013)
      return { hulls: [...frame, rod(bracket, pedal, 0.012), seat, bar], rims: [side(rear, R, tyre), side(front, R, tyre)] }
    }
    case 'wheelchair': {
      const [ax, ay, az] = WHEELCHAIR.axle
      const seat = j.holds.kind === 'wheelchair' ? j.holds.seat : WHEELCHAIR.seat
      const front = WHEELCHAIR.footAt
      const handle = WHEELCHAIR.back
      const castor = WHEELCHAIR.castor + WHEELCHAIR.castorTyre
      const wheels = [-ax, ax].flatMap((x) => [side([x, ay, az], WHEELCHAIR.wheel, WHEELCHAIR.tyre), side([x * 0.85, WHEELCHAIR.castorAt, castor], WHEELCHAIR.castor, WHEELCHAIR.castorTyre)])
      const frame = [-ax * 0.85, ax * 0.85].flatMap((x) => [
        rod([x, -0.26, seat], [x, 0.26, seat], 0.014),
        rod([x, -0.26, seat], [x, handle + 0.08, seat + 0.48], 0.014),
        rod([x, handle + 0.08, seat + 0.48], [x, handle, seat + 0.48], 0.016),
        rod([x, 0.26, seat], [x, front - 0.04, WHEELCHAIR.footrest], 0.014),
        rod([x, 0.2, seat], [x * 0.98, WHEELCHAIR.castorAt, castor], 0.012),
      ])
      const sitting = hull([], box([0, 0.01, seat - 0.03], [ax * 1.6, 0.48, 0.04]))
      const back = hull([], box([0, -0.29, seat], [ax * 1.6, 0.04, 0.44]))
      const footrest = hull([], box([0, front, WHEELCHAIR.footrest - 0.02], [0.32, 0.14, 0.02]))
      return { hulls: [...frame, sitting, back, footrest], rims: wheels }
    }
    default:
      return { hulls: [], rims: [] }
  }
}
