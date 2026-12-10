/**
 * SHP-7a: the seeded draws repeat everywhere. BLAKE3 turns a draw's key into a seed, PCG32 draws
 * from it, and each draw has its own key, so adding a draw never shifts the others.
 */
import { describe, expect, it } from 'vitest'
import { blake3, blake3Hex } from '../blake3'
import { Pcg32, unitFloat } from '../pcg32'
import { drawKey, drawSeed, drawOne, drawDesign, drawVary } from '../draws'
import type { Recipe } from '../types'

/** The reference implementation's answers for the bytes 0, 1, 2 … 250, 0, 1 … of each length. */
const BLAKE3_VECTORS: readonly (readonly [number, string])[] = [
  [0, 'af1349b9f5f9a1a6a0404dea36dcc9499bcb25c9adc112b7cc9a93cae41f3262'],
  [1, '2d3adedff11b61f14c886e35afa036736dcd87a74d27b5c1510225d0f592e213'],
  [2, '7b7015bb92cf0b318037702a6cdd81dee41224f734684c2c122cd6359cb1ee63'],
  [63, 'e9bc37a594daad83be9470df7f7b3798297c3d834ce80ba85d6e207627b7db7b'],
  [64, '4eed7141ea4a5cd4b788606bd23f46e212af9cacebacdc7d1f4c6dc7f2511b98'],
  [65, 'de1e5fa0be70df6d2be8fffd0e99ceaa8eb6e8c93a63f2d8d1c30ecb6b263dee'],
  [127, 'd81293fda863f008c09e92fc382a81f5a0b4a1251cba1634016a0f86a6bd640d'],
  [128, 'f17e570564b26578c33bb7f44643f539624b05df1a76c81f30acd548c44b45ef'],
  [129, '683aaae9f3c5ba37eaaf072aed0f9e30bac0865137bae68b1fde4ca2aebdcb12'],
  [1023, '10108970eeda3eb932baac1428c7a2163b0e924c9a9e25b35bba72b28f70bd11'],
  [1024, '42214739f095a406f3fc83deb889744ac00df831c10daa55189b5d121c855af7'],
  [1025, 'd00278ae47eb27b34faecf67b4fe263f82d5412916c1ffd97c8cb7fb814b8444'],
  [2048, 'e776b6028c7cd22a4d0ba182a8bf62205d2ef576467e838ed6f2529b85fba24a'],
  [2049, '5f4d72f40d7a5f82b15ca2b2e44b1de3c2ef86c426c95c1af0b6879522563030'],
  [3072, 'b98cb0ff3623be03326b373de6b9095218513e64f1ee2edd2525c7ad1e5cffd2'],
  [3073, '7124b49501012f81cc7f11ca069ec9226cecb8a2c850cfe644e327d22d3e1cd3'],
  [4096, '015094013f57a5277b59d8475c0501042c0b642e531b0a1c8f58d2163229e969'],
  [4097, '9b4052b38f1c5fc8b1f9ff7ac7b27cd242487b3d890d15c96a1c25b8aa0fb995'],
  [5120, '9cadc15fed8b5d854562b26a9536d9707cadeda9b143978f319ab34230535833'],
  [5121, '628bd2cb2004694adaab7bbd778a25df25c47b9d4155a55f8fbd79f2fe154cff'],
  [6144, '3e2e5b74e048f3add6d21faab3f83aa44d3b2278afb83b80b3c35164ebeca205'],
  [7168, '61da957ec2499a95d6b8023e2b0e604ec7f6b50e80a9678b89d2628e99ada77a'],
  [8192, 'aae792484c8efe4f19e2ca7d371d8c467ffb10748d8a5a1ae579948f718a2a63'],
  [8193, 'bab6c09cb8ce8cf459261398d2e7aef35700bf488116ceb94a36d0f5f1b7bc3b'],
  [16384, 'f875d6646de28985646f34ee13be9a576fd515f76b5b0a26bb324735041ddde4'],
  [31744, '62b6960e1a44bcc1eb1a611a8d6235b6b4b78f32e7abc4fb4c6cdcce94895c47'],
  [102400, 'bc3e3d41a1146b069abffad3c0d44860cf664390afce4d9661f7902e7943e085'],
]

const pattern = (length: number): Uint8Array => Uint8Array.from({ length }, (_, i) => i % 251)

describe('BLAKE3', () => {
  it('gives the reference answers, across one chunk, many chunks and an uneven tree', () => {
    for (const [length, hex] of BLAKE3_VECTORS) expect(blake3Hex(pattern(length)), String(length)).toBe(hex)
  })

  it('hashes text as its UTF-8 bytes', () => {
    expect(blake3Hex(new TextEncoder().encode('abc'))).toBe('6437b3ac38465133ffb63b75273a8db548c558465d79db03fd359c6cd5bd9d85')
    expect(blake3Hex(new TextEncoder().encode('é|ü'))).toBe('3dabdb29e1bfb9ceadf95f0351d370835422512ad5b27578f17e2f2c188df183')
    expect(blake3(new Uint8Array(0))).toHaveLength(32)
  })
})

describe('PCG32', () => {
  it('gives the published reference numbers for state 42, stream 54', () => {
    const rng = Pcg32.fromStateStream(42n, 54n)
    expect(Array.from({ length: 6 }, () => rng.nextU32())).toEqual([0xa15c02b7, 0x7b47f409, 0xba1d3330, 0x83d2f293, 0xbfa4784b, 0xcbed606e])
  })

  it('reads 16 seed bytes as the state, then the increment made odd, low word first in a 64-bit number', () => {
    const rng = Pcg32.fromSeedBytes(Uint8Array.from({ length: 16 }, (_, i) => i + 1))
    expect(rng.nextU64()).toBe(1204678643940597513n)
  })

  it('makes a number in [0, 1) from the top 53 bits of a 64-bit draw', () => {
    expect(unitFloat(0n)).toBe(0)
    expect(unitFloat(0xffffffffffffffffn)).toBe(1 - 2 ** -53)
    expect(unitFloat(1n << 63n)).toBe(0.5)
  })
})

describe('draws', () => {
  it('keys a draw by recipe, version, design seed, instance and name, joined by a bar', () => {
    expect(drawKey('louvres', 2, 0, '', 'n')).toBe('louvres|2|0||n')
    // The seed is the first 16 bytes of BLAKE3 of the key: the state, then the stream.
    expect(drawSeed('louvres|2|0||n')).toEqual(blake3(new TextEncoder().encode('louvres|2|0||n')).slice(0, 16))
  })

  it('draws the same value every time, and a different one for another name or seed', () => {
    const draw = { uniform: [0.4, 0.5] } as const
    const a = drawOne(draw, drawKey('chair', 1, 3, '', 'seat'))
    expect(drawOne(draw, drawKey('chair', 1, 3, '', 'seat'))).toBe(a)
    expect(drawOne(draw, drawKey('chair', 1, 4, '', 'seat'))).not.toBe(a)
    expect(drawOne(draw, drawKey('chair', 1, 3, '', 'back'))).not.toBe(a)
    expect(drawOne(draw, drawKey('chair', 2, 3, '', 'seat'))).not.toBe(a)
  })

  it('keeps each kind of draw inside its range, with the spread its kind gives', () => {
    const values = (draw: Parameters<typeof drawOne>[0]): number[] =>
      Array.from({ length: 2000 }, (_, i) => drawOne(draw, drawKey('test', 1, i, '', 'x')) as number)
    const uniform = values({ uniform: [2, 4] })
    expect(Math.min(...uniform)).toBeGreaterThanOrEqual(2)
    expect(Math.max(...uniform)).toBeLessThan(4)
    expect(uniform.reduce((s, v) => s + v, 0) / uniform.length).toBeCloseTo(3, 1)
    const log = values({ logUniform: [0.01, 100] })
    expect(Math.min(...log)).toBeGreaterThanOrEqual(0.01)
    expect(Math.max(...log)).toBeLessThan(100)
    // Half of a log-uniform draw falls under the geometric middle.
    expect(log.filter((v) => v < 1).length / log.length).toBeCloseTo(0.5, 1)
    const normal = values({ normal: [0.45, 0.02], low: 0.42, high: 0.5 })
    expect(Math.min(...normal)).toBeGreaterThanOrEqual(0.42)
    expect(Math.max(...normal)).toBeLessThanOrEqual(0.5)
    expect(normal.reduce((s, v) => s + v, 0) / normal.length).toBeCloseTo(0.45, 2)
  })

  it('picks by weight', () => {
    const picks = Array.from({ length: 3000 }, (_, i) => drawOne({ pick: [['cane', 1], ['wood', 3]] }, drawKey('t', 1, i, '', 'back')))
    expect(new Set(picks)).toEqual(new Set(['cane', 'wood']))
    expect(picks.filter((p) => p === 'wood').length / picks.length).toBeCloseTo(0.75, 1)
  })

  const chair: Recipe = {
    recipe: 'seating/chair',
    version: 1,
    name: 'Chair',
    design: { seat: { uniform: [0.42, 0.46], unit: 'm' }, back: { pick: [['cane', 1], ['slats', 1]] } },
    vary: { squash: [-0.01, 0.01], turn: [-2, 2] },
    steps: [{ op: 'box', name: 'seat', size: [0.4, 0.4, 'seat'], at: [0, 0, 0] }],
    out: 'seat',
  }

  it('draws a design once from the design seed: every copy with one seed matches', () => {
    expect(drawDesign(chair, 3)).toEqual(drawDesign(chair, 3))
    expect(drawDesign(chair, 3)).not.toEqual(drawDesign(chair, 4))
  })

  it('draws a placing\'s variation from its own seed, so two placings differ', () => {
    const one = drawVary(chair, 3, 'ground/item/chair-1')
    expect(drawVary(chair, 3, 'ground/item/chair-1')).toEqual(one)
    expect(drawVary(chair, 3, 'ground/item/chair-2')).not.toEqual(one)
    expect(one['squash']).toBeGreaterThanOrEqual(-0.01)
    expect(one['turn']).toBeLessThanOrEqual(2)
  })

  it('never shifts a draw when another is added', () => {
    const more: Recipe = { ...chair, design: { arm: { uniform: [0, 1] }, ...chair.design } }
    const before = drawDesign(chair, 7)
    const after = drawDesign(more, 7)
    expect(after['seat']).toBe(before['seat'])
    expect(after['back']).toBe(before['back'])
  })

  it('gives these numbers on every system: the values a Rust mirror is held to', () => {
    const rng = Pcg32.fromSeedBytes(drawSeed('louvres|2|0||n'))
    expect([rng.nextU32(), rng.nextU32(), rng.nextU64()]).toEqual([1364112674, 52893477, 10675114596789835438n])
    expect(drawOne({ uniform: [0, 1] }, drawKey('seating/chair', 1, 3, '', 'seat'))).toBe(0.6205464702067869)
    expect(drawOne({ logUniform: [0.01, 100] }, drawKey('seating/chair', 1, 3, '', 'seat'))).toBe(3.035189987031883)
    expect(drawOne({ normal: [0.45, 0.015], low: 0.42, high: 0.48 }, drawKey('seating/chair', 1, 3, '', 'seat'))).toBe(0.43832695562139923)
    expect(drawOne({ pick: [['slats', 2], ['cane', 1]] }, drawKey('seating/chair', 1, 3, '', 'back'))).toBe('slats')
    expect(drawOne({ uniform: [-0.005, 0.005] }, drawKey('seating/chair', 1, 3, 'ground/item/chair-1', 'squash'))).toBe(-0.004936971901968638)
  })

  it('refuses a key part that holds the bar, which would make two keys one', () => {
    expect(() => drawKey('chair', 1, 0, 'a|b', 'seat')).toThrow()
    expect(() => drawKey('chair', 1, 0.5, '', 'seat')).toThrow()
  })
})
