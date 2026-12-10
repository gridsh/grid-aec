/**
 * Sine, cosine, the natural logarithm and the exponential for the set recipes (SHP-7a), worked
 * out with + − × ÷, floor and the bits of a 64-bit number only.
 *
 * A library's `sin` or `log` may differ in its last bit from one system or language to the next,
 * and a recipe's `floor(…)` can turn that bit into one more blade. These operations are rounded
 * the same way everywhere (IEEE 754), so the same recipe gives the same numbers on every system,
 * and the Rust mirror gives them too if it does the same operations in the same order, with no
 * fused multiply-add. Each series is a Taylor series, taken far enough that the next term is
 * below the last bit over the reduced range.
 *
 * Angles are degrees, as everything a person or agent types: a quarter turn is reduced exactly,
 * so `sin(180)` is 0 and `cos(90)` is 0, which no radian sine gives.
 */

/** 1/3!, 1/5!, … 1/17!: every factorial here is exact in a 64-bit number. */
const SINE = [1 / 6, 1 / 120, 1 / 5040, 1 / 362880, 1 / 39916800, 1 / 6227020800, 1 / 1307674368000, 1 / 355687428096000]
/** 1/2!, 1/4!, … 1/16!. */
const COSINE = [1 / 2, 1 / 24, 1 / 720, 1 / 40320, 1 / 3628800, 1 / 479001600, 1 / 87178291200, 1 / 20922789888000]
/** 1/1!, 1/2!, … 1/17!, for the exponential. */
const EXPONENTIAL = [1, 1 / 2, 1 / 6, 1 / 24, 1 / 120, 1 / 720, 1 / 5040, 1 / 40320, 1 / 362880, 1 / 3628800, 1 / 39916800, 1 / 479001600, 1 / 6227020800, 1 / 87178291200, 1 / 1307674368000, 1 / 20922789888000, 1 / 355687428096000]

const RADIANS_PER_DEGREE = Math.PI / 180
const SQRT2 = Math.SQRT2
/** ln 2, split so that k × the high part is exact for any exponent k. */
const LN2_HIGH = 0.6931471803691238
const LN2_LOW = 1.9082149292705877e-10
const LN2 = Math.LN2

/** sin t for t in [0, π/4]. */
function sinSeries(t: number): number {
  const t2 = t * t
  let sum = SINE[7]!
  for (let k = 6; k >= 0; k--) sum = (k % 2 === 0 ? -SINE[k]! : SINE[k]!) + t2 * sum
  return t + t * t2 * sum
}

/** cos t for t in [0, π/4]. */
function cosSeries(t: number): number {
  const t2 = t * t
  let sum = COSINE[7]!
  for (let k = 6; k >= 0; k--) sum = (k % 2 === 0 ? -COSINE[k]! : COSINE[k]!) + t2 * sum
  return 1 + t2 * sum
}

/** The angle in [0, 360) and its quarter: 0 to 3, with what is left of it in [0, 90). */
function quarter(degrees: number): readonly [number, number] {
  let turn = degrees - 360 * Math.floor(degrees / 360)
  if (turn >= 360) turn -= 360
  const q = Math.floor(turn / 90)
  return [q, turn - 90 * q]
}

/** sin and cos of x degrees, x in [0, 90). */
function firstQuarter(x: number): readonly [number, number] {
  if (x <= 45) {
    const t = x * RADIANS_PER_DEGREE
    return [sinSeries(t), cosSeries(t)]
  }
  // 90 − x is exact for x in [45, 90].
  const t = (90 - x) * RADIANS_PER_DEGREE
  return [cosSeries(t), sinSeries(t)]
}

/** The sine of an angle in degrees. Adding 0 turns −0 into 0. */
export function sinDeg(degrees: number): number {
  if (!Number.isFinite(degrees)) return NaN
  const [q, x] = quarter(degrees)
  const [s, c] = firstQuarter(x)
  return (q === 0 ? s : q === 1 ? c : q === 2 ? -s : -c) + 0
}

/** The cosine of an angle in degrees. */
export function cosDeg(degrees: number): number {
  if (!Number.isFinite(degrees)) return NaN
  const [q, x] = quarter(degrees)
  const [s, c] = firstQuarter(x)
  return (q === 0 ? c : q === 1 ? -s : q === 2 ? -c : s) + 0
}

const view = new DataView(new ArrayBuffer(8))

/** 2 to the power k, for k from −1022 to 1023, made from its bits. */
function twoTo(k: number): number {
  view.setUint32(0, ((k + 1023) << 20) >>> 0)
  view.setUint32(4, 0)
  return view.getFloat64(0)
}

/** The natural logarithm of x. NaN for x ≤ 0, as a logarithm has none there. */
export function ln(x: number): number {
  if (!(x > 0)) return NaN
  if (x === Infinity) return Infinity
  let scaled = x
  let exponent = 0
  // A number too small to have its leading bit is made large enough first.
  if (scaled < 2.2250738585072014e-308) {
    scaled *= 18014398509481984 // 2^54
    exponent -= 54
  }
  view.setFloat64(0, scaled)
  const high = view.getUint32(0)
  exponent += ((high >>> 20) & 0x7ff) - 1023
  // The same bits with the exponent of 1: the mantissa, in [1, 2).
  view.setUint32(0, (high & 0x800fffff) | 0x3ff00000)
  let m = view.getFloat64(0)
  if (m > SQRT2) {
    m /= 2
    exponent += 1
  }
  // ln m = 2 atanh s, s = (m − 1)/(m + 1), |s| < 0.172.
  const s = (m - 1) / (m + 1)
  const s2 = s * s
  let sum = 1 / 21
  for (let k = 19; k >= 1; k -= 2) sum = 1 / k + s2 * sum
  return exponent * LN2_HIGH + (exponent * LN2_LOW + 2 * s * sum)
}

/** e to the power x. */
export function exp(x: number): number {
  if (Number.isNaN(x)) return NaN
  if (x > 709.782712893384) return Infinity
  if (x < -745.1332191019412) return 0
  const k = roundHalfAway(x / LN2)
  const r = x - k * LN2_HIGH - k * LN2_LOW
  let sum = EXPONENTIAL[16]!
  for (let j = 15; j >= 0; j--) sum = EXPONENTIAL[j]! + r * sum
  const er = 1 + r * sum
  // 2^k in two halves, so a k past an exponent's range still scales.
  const half = k > 0 ? Math.floor(k / 2) : -Math.floor(-k / 2)
  return er * twoTo(half) * twoTo(k - half)
}

/** The nearest whole number, a half rounded away from zero (as Rust's `f64::round`). */
export function roundHalfAway(x: number): number {
  if (!Number.isFinite(x)) return x
  if (x < 0) return -roundHalfAway(-x) + 0
  const whole = Math.floor(x)
  return x - whole >= 0.5 ? whole + 1 : whole
}
