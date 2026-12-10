/**
 * BLAKE3's hash of a short text (SHP-7a): a draw's seed is its first bytes, so TypeScript and Rust
 * (the `blake3` crate) key every draw alike.
 *
 * Written from the function's published description: J. O'Connor, J.-P. Aumasson, S. Neves and
 * Z. Wilcox-O'Hearn, "BLAKE3: one function, fast everywhere" (2020). Only the plain hash with a
 * 32-byte answer: no key, no key derivation, no longer output. Speed does not matter here; the
 * keys are a few dozen bytes. Its shape (compression, chunk and parent outputs, a stack of
 * subtrees) is the paper's and the reference implementation's (CC0-1.0 or Apache-2.0). The tests
 * hold it to the reference implementation's answers.
 */

const IV = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19] as const
/** The order the message words are taken in, from one round to the next. */
const PERMUTATION = [2, 6, 3, 10, 7, 0, 4, 13, 1, 11, 12, 5, 9, 14, 15, 8] as const
const CHUNK_START = 1
const CHUNK_END = 2
const PARENT = 4
const ROOT = 8
const BLOCK_BYTES = 64
const CHUNK_BYTES = 1024

const rotateRight = (x: number, n: number): number => ((x >>> n) | (x << (32 - n))) >>> 0

/** The mixing function on four words of the state and two of the message. */
function mix(s: Uint32Array, a: number, b: number, c: number, d: number, x: number, y: number): void {
  s[a] = (s[a]! + s[b]! + x) >>> 0
  s[d] = rotateRight(s[d]! ^ s[a]!, 16)
  s[c] = (s[c]! + s[d]!) >>> 0
  s[b] = rotateRight(s[b]! ^ s[c]!, 12)
  s[a] = (s[a]! + s[b]! + y) >>> 0
  s[d] = rotateRight(s[d]! ^ s[a]!, 8)
  s[c] = (s[c]! + s[d]!) >>> 0
  s[b] = rotateRight(s[b]! ^ s[c]!, 7)
}

/** The compression function: seven rounds over a 16-word state; the first eight words out. */
function compress(chaining: Uint32Array, block: Uint32Array, counter: number, length: number, flags: number): Uint32Array {
  const s = new Uint32Array(16)
  s.set(chaining, 0)
  s.set(IV.slice(0, 4), 8)
  s[12] = counter >>> 0
  s[13] = Math.floor(counter / 0x100000000) >>> 0
  s[14] = length
  s[15] = flags
  let m = Uint32Array.from(block)
  for (let round = 0; round < 7; round++) {
    mix(s, 0, 4, 8, 12, m[0]!, m[1]!)
    mix(s, 1, 5, 9, 13, m[2]!, m[3]!)
    mix(s, 2, 6, 10, 14, m[4]!, m[5]!)
    mix(s, 3, 7, 11, 15, m[6]!, m[7]!)
    mix(s, 0, 5, 10, 15, m[8]!, m[9]!)
    mix(s, 1, 6, 11, 12, m[10]!, m[11]!)
    mix(s, 2, 7, 8, 13, m[12]!, m[13]!)
    mix(s, 3, 4, 9, 14, m[14]!, m[15]!)
    if (round < 6) m = Uint32Array.from(PERMUTATION, (i) => m[i]!)
  }
  const out = new Uint32Array(8)
  for (let i = 0; i < 8; i++) out[i] = (s[i]! ^ s[i + 8]!) >>> 0
  return out
}

/** A 64-byte block of `bytes` from `start` as 16 little-endian words, zero after its end. */
function blockWords(bytes: Uint8Array, start: number, end: number): Uint32Array {
  const words = new Uint32Array(16)
  for (let i = start; i < end; i++) {
    const at = i - start
    words[at >> 2] = (words[at >> 2]! | (bytes[i]! << (8 * (at & 3)))) >>> 0
  }
  return words
}

/** What is left to compress last: once as a chaining value, or once more as the root. */
interface Output {
  readonly chaining: Uint32Array
  readonly block: Uint32Array
  readonly counter: number
  readonly length: number
  readonly flags: number
}

/** A chunk of at most 1024 bytes, every block but the last compressed. */
function chunkOutput(bytes: Uint8Array, start: number, end: number, index: number): Output {
  let chaining: Uint32Array = Uint32Array.from(IV)
  const blocks = Math.max(1, Math.ceil((end - start) / BLOCK_BYTES))
  for (let b = 0; b < blocks - 1; b++) {
    const from = start + b * BLOCK_BYTES
    chaining = compress(chaining, blockWords(bytes, from, from + BLOCK_BYTES), index, BLOCK_BYTES, b === 0 ? CHUNK_START : 0)
  }
  const from = start + (blocks - 1) * BLOCK_BYTES
  return { chaining, block: blockWords(bytes, from, end), counter: index, length: end - from, flags: (blocks === 1 ? CHUNK_START : 0) | CHUNK_END }
}

function parentOutput(left: Uint32Array, right: Uint32Array): Output {
  const block = new Uint32Array(16)
  block.set(left, 0)
  block.set(right, 8)
  return { chaining: Uint32Array.from(IV), block, counter: 0, length: BLOCK_BYTES, flags: PARENT }
}

const chainingValue = (o: Output): Uint32Array => compress(o.chaining, o.block, o.counter, o.length, o.flags)

/** BLAKE3's 32-byte hash of `bytes`. */
export function blake3(bytes: Uint8Array): Uint8Array {
  const chunks = Math.max(1, Math.ceil(bytes.length / CHUNK_BYTES))
  // The chaining values of whole subtrees not yet joined, as in the paper's incremental hashing:
  // after chunk n + 1, one parent is joined for each trailing zero bit of n + 1.
  const stack: Uint32Array[] = []
  for (let c = 0; c < chunks - 1; c++) {
    let value = chainingValue(chunkOutput(bytes, c * CHUNK_BYTES, (c + 1) * CHUNK_BYTES, c))
    let total = c + 1
    while ((total & 1) === 0) {
      value = chainingValue(parentOutput(stack.pop()!, value))
      total /= 2
    }
    stack.push(value)
  }
  let output = chunkOutput(bytes, (chunks - 1) * CHUNK_BYTES, bytes.length, chunks - 1)
  while (stack.length > 0) output = parentOutput(stack.pop()!, chainingValue(output))
  const words = compress(output.chaining, output.block, 0, output.length, output.flags | ROOT)
  const out = new Uint8Array(32)
  for (let i = 0; i < 32; i++) out[i] = (words[i >> 2]! >>> (8 * (i & 3))) & 0xff
  return out
}

/** The hash as 64 hexadecimal digits. */
export function blake3Hex(bytes: Uint8Array): string {
  return [...blake3(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
