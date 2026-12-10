/**
 * PCG32, the one small generator every set recipe draws with (SHP-7a): a 64-bit linear
 * congruential state whose output is permuted by a xorshift and a random rotation (XSH RR, 64-bit
 * state, 32-bit output). M. E. O'Neill, "PCG: A Family of Simple Fast Space-Efficient
 * Statistically Good Algorithms for Random Number Generation", Harvey Mudd College,
 * HMC-CS-2014-0905 (2014).
 *
 * Seeded as Rust's `rand_pcg::Pcg32` is, so the two give the same numbers: `fromStateStream` is
 * its `new(state, stream)`, `fromSeedBytes` its `from_seed`, and `nextU64` its two 32-bit draws,
 * the low word first. The tests hold it to the published reference numbers.
 */

const MASK = 0xffffffffffffffffn
const MULTIPLIER = 6364136223846793005n

export class Pcg32 {
  private state: bigint
  private readonly increment: bigint

  private constructor(state: bigint, increment: bigint) {
    this.increment = increment & MASK
    // Away from the starting value: add the increment, then one step.
    this.state = (state + this.increment) & MASK
    this.step()
  }

  /** The generator of one state on one stream; the stream sets the (odd) increment. */
  static fromStateStream(state: bigint, stream: bigint): Pcg32 {
    return new Pcg32(state & MASK, ((stream << 1n) | 1n) & MASK)
  }

  /** The generator of 16 seed bytes: the state, then the increment made odd, little-endian. */
  static fromSeedBytes(seed: Uint8Array): Pcg32 {
    const word = (from: number): bigint => {
      let value = 0n
      for (let i = 7; i >= 0; i--) value = (value << 8n) | BigInt(seed[from + i] ?? 0)
      return value
    }
    return new Pcg32(word(0), word(8) | 1n)
  }

  private step(): void {
    this.state = (this.state * MULTIPLIER + this.increment) & MASK
  }

  /** The next 32-bit number. */
  nextU32(): number {
    const old = this.state
    this.step()
    const rotation = Number(old >> 59n)
    const shifted = Number((((old >> 18n) ^ old) >> 27n) & 0xffffffffn)
    return ((shifted >>> rotation) | (shifted << ((32 - rotation) & 31))) >>> 0
  }

  /** The next 64-bit number: two 32-bit ones, the first the low word. */
  nextU64(): bigint {
    const low = BigInt(this.nextU32())
    const high = BigInt(this.nextU32())
    return (high << 32n) | low
  }

  /** The next number in [0, 1). */
  nextUnit(): number {
    return unitFloat(this.nextU64())
  }
}

/** A number in [0, 1) from the top 53 bits of a 64-bit draw, each step 2^−53. */
export function unitFloat(draw: bigint): number {
  return Number(draw >> 11n) * 2 ** -53
}
