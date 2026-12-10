/**
 * CON-1: the scene, in TypeScript. The scene is written here and read by the engine's Rust
 * crate (`engine/crates/grid-scene`), so most tests here share their fixtures with the crate's:
 * the file TypeScript writes, the one Rust writes back, the ids and seeds, and the scenes both
 * must refuse, each with the same code, rule and place.
 *
 * Run with GRID_WRITE_GOLDEN=1 to write the TypeScript side's fixtures again.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { blake3 } from '../../../recipes/blake3'
import {
  checkLineScene,
  checkScene,
  compareIds,
  frameScene,
  idOf,
  LINE_SCENE_CONTRACT,
  namedFiles,
  readLineScene,
  readScene,
  SCENE_CONTRACT,
  SCENE_MAGIC,
  SCENE_VERSION,
  SceneBlock,
  SceneError,
  seedOf,
  writeLineScene,
  writeScene,
} from '../scene'
import type { EngineError, LineAsk, LineDrawer, LineScene, Scene } from '../scene'
import { EVERY_KIND_ERROR, everyKindLineAsk, everyKindLines, everyKindLineScene, everyKindScene } from './everyKind'

const FIXTURES = resolve(__dirname, '../../../../../../engine/crates/grid-scene/tests/fixtures')
const fixture = (name: string): string => join(FIXTURES, name)
const WRITE = process.env['GRID_WRITE_GOLDEN'] === '1'

/** Writes a fixture when asked to, and reads it back. */
function golden(name: string, made: Uint8Array | string): Uint8Array {
  if (WRITE) writeFileSync(fixture(name), made)
  return new Uint8Array(readFileSync(fixture(name)))
}

/** What a refusal looks like, for comparing: its code, ids and the values a case names. */
function refusal(run: () => unknown): EngineError {
  try {
    run()
  } catch (error) {
    if (error instanceof SceneError) return { code: error.code, ids: error.ids, values: error.values }
    throw error
  }
  throw new Error('not refused')
}

describe('the container', () => {
  it('is the magic word, the JSON length, a zero, the JSON padded with spaces to 16 bytes, then the block', () => {
    const { scene, block } = everyKindScene()
    const bytes = writeScene(scene, block)
    expect(new TextDecoder().decode(bytes.subarray(0, 8))).toBe(SCENE_MAGIC)
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const length = view.getUint32(8, true)
    expect(view.getUint32(12, true)).toBe(0)
    expect(length % 16).toBe(0)
    const json = new TextDecoder().decode(bytes.subarray(16, 16 + length))
    expect(json).toMatch(/^\{"assemblies":/)
    expect(json.trimEnd().length).toBeGreaterThan(length - 16)
    expect(json.slice(json.trimEnd().length)).toMatch(/^ *$/)
    expect([...bytes.subarray(16 + length)]).toEqual([...block])
  })

  it('reads back what it wrote, value for value', () => {
    const { scene, block } = everyKindScene()
    const read = readScene(writeScene(scene, block))
    expect(read.scene).toEqual(scene)
    expect([...read.block]).toEqual([...block])
  })

  it('writes every map and object in the byte order of its keys, the same bytes every time', () => {
    const { scene, block } = everyKindScene()
    const once = writeScene(scene, block)
    const shuffled = JSON.parse(JSON.stringify(scene), (_, v) =>
      v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).reverse()) : v
    ) as Scene
    expect([...writeScene(shuffled, block)]).toEqual([...once])
    const json = new TextDecoder().decode(once.subarray(16, 16 + new DataView(once.buffer).getUint32(8, true)))
    expect(json.indexOf('"cavity"')).toBeLessThan(json.indexOf('"edgeDistance"'))
    expect(json.indexOf('"back"')).toBeLessThan(json.indexOf('"padded"'))
  })

  it('is the golden file the crate reads, byte for byte', () => {
    const { scene, block } = everyKindScene()
    const made = writeScene(scene, block)
    expect([...golden('every-kind.gridscene', made)]).toEqual([...made])
  })
})

describe('the binary block', () => {
  it('lays each buffer at a multiple of its number size, little-endian, and counts elements, not bytes', () => {
    const block = new SceneBlock()
    expect(block.add('u8', [1, 2, 3])).toEqual({ offset: 0, count: 3, kind: 'u8' })
    expect(block.add('f32x3', [1, 2, 3, 4, 5, 6])).toEqual({ offset: 4, count: 2, kind: 'f32x3' })
    expect(block.add('u16', [258])).toEqual({ offset: 28, count: 1, kind: 'u16' })
    expect(block.add('f32x2', [0.5, 0.25])).toEqual({ offset: 32, count: 1, kind: 'f32x2' })
    expect(block.add('f16', [0x3c00])).toEqual({ offset: 40, count: 1, kind: 'f16' })
    const bytes = block.bytes()
    expect([...bytes.subarray(0, 4)]).toEqual([1, 2, 3, 0])
    expect([...bytes.subarray(4, 8)]).toEqual([0, 0, 0x80, 0x3f])
    expect([...bytes.subarray(28, 30)]).toEqual([2, 1])
    expect([...bytes.subarray(40, 42)]).toEqual([0, 0x3c])
  })

  it('refuses values that do not fill whole elements', () => {
    expect(() => new SceneBlock().add('f32x3', [1, 2])).toThrow(RangeError)
  })
})

describe('ids and seeds', () => {
  it('takes a path\'s 64-bit id from the first 8 bytes of its BLAKE3, little-endian', () => {
    // BLAKE3 of nothing starts af 13 49 b9 f5 f9 a1 a6; of "abc", 64 37 b3 ac 38 46 51 33.
    expect(idOf('')).toBe(0xa6a1f9f5b94913afn)
    expect(idOf('abc')).toBe(0x33514638acb33764n)
  })

  it('gives the ids and seeds the crate is held to', () => {
    const paths = ['ground/window/w-kitchen/glass', 'site/tree/oak-1', '@flat/room/living', 'f37/room/living-37b:ceiling-light', 'café/room/é', '𝔾/room/1']
    const seeds = [
      ['every-kind', 'ground/wall/w1', 'grain', 0],
      ['every-kind', 'ground/wall/w1', 'grain', 1],
      ['p', 'site/tree/oak-1', 'leaves', 9007199254740991],
    ] as const
    const made = JSON.stringify(
      {
        ids: paths.map((path) => ({ path, id: idOf(path).toString(16).padStart(16, '0') })),
        seeds: seeds.map(([project, path, purpose, n]) => ({ project, path, purpose, n, seed: seedOf(project, path, purpose, n).toString(16).padStart(16, '0') })),
      },
      null,
      2
    )
    const read = JSON.parse(new TextDecoder().decode(golden('ids.json', `${made}\n`))) as {
      ids: { path: string; id: string }[]
      seeds: { project: string; path: string; purpose: string; n: number; seed: string }[]
    }
    for (const { path, id } of read.ids) expect(idOf(path).toString(16).padStart(16, '0'), path).toBe(id)
    for (const { project, path, purpose, n, seed } of read.seeds) expect(seedOf(project, path, purpose, n).toString(16).padStart(16, '0')).toBe(seed)
    expect(read.ids).toHaveLength(paths.length)
  })

  it('keys a seed by project, id path, purpose and number, joined by bars', () => {
    const key = new TextEncoder().encode('every-kind|ground/wall/w1|grain|0')
    const bytes = blake3(key)
    let expected = 0n
    for (let i = 7; i >= 0; i--) expected = (expected << 8n) | BigInt(bytes[i]!)
    expect(seedOf('every-kind', 'ground/wall/w1', 'grain', 0)).toBe(expected)
  })

  it('refuses a seed number outside 0 to 2^53 − 1, and a key part holding a bar', () => {
    expect(refusal(() => seedOf('p', 'a', 'b', -1)).values['rule']).toBe('range')
    expect(refusal(() => seedOf('p', 'a', 'b', 0.5)).values['rule']).toBe('range')
    expect(refusal(() => seedOf('p', 'a', 'b', 2 ** 53)).values['rule']).toBe('range')
    expect(refusal(() => seedOf('p|q', 'a', 'b', 0)).values['rule']).toBe('id')
  })

  it('orders ids by their UTF-8 bytes, so a character past U+FFFF sorts after U+FFFD', () => {
    expect(compareIds('a', 'b')).toBeLessThan(0)
    expect(compareIds('a/b', 'a')).toBeGreaterThan(0)
    expect(compareIds('@flat', 'ground')).toBeLessThan(0)
    expect(compareIds('�', '𝔾')).toBeLessThan(0)
    expect(compareIds('𝔾', '�')).toBeGreaterThan(0)
    expect(compareIds('é', 'é')).toBe(0)
    const sorted = ['𝔾', '�', 'z', 'é', 'A'].sort(compareIds)
    const bytes = (s: string): string => [...new TextEncoder().encode(s)].map((b) => b.toString(16).padStart(2, '0')).join('')
    expect(sorted.map(bytes)).toEqual(sorted.map(bytes).slice().sort())
  })
})

describe('the scene Rust writes back', () => {
  it('reads as the scene TypeScript wrote, numbers compared at 32 bits where the contract stores 32', () => {
    const { scene, block } = everyKindScene()
    const path = fixture('every-kind.rust.gridscene')
    expect(existsSync(path), 'the crate\'s tests write this file').toBe(true)
    const read = readScene(new Uint8Array(readFileSync(path)))
    expect(differences(read.scene, scene, '')).toEqual([])
    expect([...read.block]).toEqual([...block])
  })

  it('reads the line scene, line ask, lines and error Rust writes back', () => {
    const path = fixture('every-kind.rust.json')
    expect(existsSync(path), 'the crate\'s tests write this file').toBe(true)
    const read = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>
    const made = { engineError: EVERY_KIND_ERROR, lineAsk: everyKindLineAsk(), lineScene: everyKindLineScene(), lines: everyKindLines() }
    expect(differences(read, made, '')).toEqual([])
    expect(readLineScene(JSON.stringify(read['lineScene']))).toEqual(everyKindLineScene())
  })
})

describe('the line scene', () => {
  it('writes canonical JSON that reads back as itself, the golden the crate reads', () => {
    const made = { engineError: EVERY_KIND_ERROR, lineAsk: everyKindLineAsk(), lineScene: JSON.parse(writeLineScene(everyKindLineScene())) as LineScene, lines: everyKindLines() }
    const text = `${JSON.stringify(made, null, 2)}\n`
    const read = JSON.parse(new TextDecoder().decode(golden('every-kind.json', text))) as typeof made
    expect(read).toEqual(made)
    expect(readLineScene(writeLineScene(everyKindLineScene()))).toEqual(everyKindLineScene())
    expect(writeLineScene(everyKindLineScene())).toMatch(/^\{"contract":"grid-line-scene","curves":/)
    expect(LINE_SCENE_CONTRACT).toBe('grid-line-scene')
  })

  it('accepts a part drawn by several faces, in order', () => {
    expect(() => checkLineScene(everyKindLineScene())).not.toThrow()
  })
})

describe('the line ask', () => {
  it('may leave out the figures it wishes for, and then writes no wish', () => {
    const asked = everyKindLineAsk()
    // Typed as the contract has it: `wish` may be left out.
    const ask: LineAsk = { ...asked, figures: { treatment: 'line', seed: 2, density: 0.25 } }
    const text = JSON.stringify(ask)
    expect(text).not.toContain('"wish"')
    expect(JSON.parse(text)).toEqual(ask)
  })

  it('is answered later by the line crate, whose drawing may be split between workers', async () => {
    const drawer: LineDrawer = { lines: () => Promise.resolve(everyKindLines()) }
    await expect(drawer.lines(everyKindLineScene(), everyKindLineAsk())).resolves.toEqual(everyKindLines())
  })
})

interface Case {
  readonly fault: string
  readonly set?: readonly (readonly [string, unknown])[]
  readonly remove?: readonly string[]
  readonly buffer?: readonly { readonly at: string; readonly element: number; readonly type: 'f32' | 'u32' | 'u16' | 'u8'; readonly value: number | string }[]
  readonly bytes?: readonly (readonly [number, number])[]
  readonly json?: string
  readonly code: string
  readonly ids: readonly string[]
  readonly values: Readonly<Record<string, string | number>>
}

const cases = JSON.parse(readFileSync(fixture('refused.json'), 'utf8')) as { readonly scene: readonly Case[]; readonly lineScene: readonly Case[] }

/** The JSON pointer's parts. */
const pointer = (at: string): string[] => at.split('/').slice(1).map((p) => p.replace(/~1/g, '/').replace(/~0/g, '~'))

function patch(value: unknown, c: Case): unknown {
  const copy = JSON.parse(JSON.stringify(value)) as unknown
  for (const [at, to] of c.set ?? []) {
    const parts = pointer(at)
    const parent = parts.slice(0, -1).reduce((v, p) => (v as Record<string, unknown>)[p], copy) as Record<string, unknown>
    parent[parts[parts.length - 1]!] = to
  }
  for (const at of c.remove ?? []) {
    const parts = pointer(at)
    const parent = parts.slice(0, -1).reduce((v, p) => (v as Record<string, unknown>)[p], copy) as Record<string, unknown>
    delete parent[parts[parts.length - 1]!]
  }
  return copy
}

const SIZES = { f32: 4, u32: 4, u16: 2, u8: 1 } as const

function patchBlock(scene: unknown, block: Uint8Array, c: Case): Uint8Array {
  const out = block.slice()
  const view = new DataView(out.buffer)
  for (const { at, element, type, value } of c.buffer ?? []) {
    const ref = pointer(at).reduce((v, p) => (v as Record<string, unknown>)[p], scene) as { offset: number }
    const where = ref.offset + element * SIZES[type]
    const n = Number(value)
    if (type === 'f32') view.setFloat32(where, n, true)
    else if (type === 'u32') view.setUint32(where, n, true)
    else if (type === 'u16') view.setUint16(where, n, true)
    else view.setUint8(where, n)
  }
  return out
}

function expectRefusal(found: EngineError, c: Case): void {
  expect(found.code, c.fault).toBe(c.code)
  expect(found.ids, c.fault).toEqual(c.ids)
  for (const [key, value] of Object.entries(c.values)) expect(found.values[key], `${c.fault}: ${key}`).toEqual(value)
}

describe('the scenes both languages refuse', () => {
  // Read when a test runs, after the test above has written it.
  const base = (): { readonly scene: Scene; readonly block: Uint8Array } => readScene(new Uint8Array(readFileSync(fixture('every-kind.gridscene'))))

  for (const c of cases.scene) {
    it(`refuses ${c.fault}, as the crate does`, () => {
      let bytes: Uint8Array
      if (c.bytes) {
        bytes = new Uint8Array(readFileSync(fixture('every-kind.gridscene')))
        for (const [at, value] of c.bytes) bytes[at] = value
      } else {
        const read = base()
        const scene = patch(read.scene, c)
        bytes = frameScene(c.json ?? JSON.stringify(scene), patchBlock(scene, read.block, c))
      }
      expectRefusal(refusal(() => readScene(bytes)), c)
    })
  }

  for (const c of cases.scene.filter((c) => !c.bytes && !c.json && c.code !== 'engine/wrong-version' && c.values['rule'] !== 'contract')) {
    it(`refuses to write ${c.fault}`, () => {
      const read = base()
      const scene = patch(read.scene, c) as Scene
      expectRefusal(refusal(() => writeScene(scene, patchBlock(scene, read.block, c))), c)
    })
  }

  for (const c of cases.lineScene) {
    it(`refuses a line scene with ${c.fault}, as the crate does`, () => {
      const text = c.json ?? JSON.stringify(patch(everyKindLineScene(), c))
      expectRefusal(refusal(() => readLineScene(text)), c)
    })
  }
})

describe('what only TypeScript can be handed', () => {
  const base = (): { scene: Scene; block: Uint8Array } => everyKindScene()
  type Loose = Record<string, unknown>

  it('refuses NaN and infinity, which JSON would write as null, naming the part', () => {
    const { scene, block } = base()
    const nan = { ...scene, meshes: scene.meshes.map((m, i) => (i === 1 ? { ...m, edgeRadius: Number.NaN } : m)) }
    expect(refusal(() => writeScene(nan, block))).toEqual({ code: 'engine/bad-scene', ids: ['ground/wall/w1'], values: { rule: 'finite', at: '/meshes/1/edgeRadius' } })
    const far = { ...scene, origin: [Number.POSITIVE_INFINITY, 0, 0] as const }
    expect(refusal(() => writeScene(far, block)).values).toEqual({ rule: 'finite', at: '/origin/0' })
  })

  it('refuses a field left undefined, which JSON would leave out', () => {
    const { scene, block } = base()
    const missing = { ...scene, sky: { ...scene.sky, haze: undefined } } as unknown as Scene
    expect(refusal(() => writeScene(missing, block)).values).toEqual({ rule: 'shape', at: '/sky/haze' })
  })

  it('refuses text the engine cannot hold: a lone surrogate', () => {
    const { scene, block } = base()
    const lone = { ...scene, projectId: 'a\uD800' }
    expect(refusal(() => writeScene(lone, block)).values).toMatchObject({ rule: 'shape', at: '/projectId' })
  })

  it('refuses two id paths with one 64-bit id', () => {
    const { scene, block } = base()
    const clash = (path: string): bigint => (path === 'site/fog' || path === 'first' ? 7n : idOf(path))
    expect(refusal(() => checkScene(scene, block, { idOf: clash }))).toEqual({
      code: 'engine/bad-scene',
      ids: ['first', 'site/fog'],
      values: { rule: 'id-clash', id: '0000000000000007' },
    })
  })

  it('refuses assemblies placed more than three deep', () => {
    const { scene, block } = base()
    const city = {
      id: '@city',
      instances: [{ ...scene.instances[4]!, id: '@city/t1', copy: null }],
      lights: [],
      rooms: [],
      portals: [],
    }
    const deep = { ...scene, assemblies: [city, ...scene.assemblies], instances: scene.instances.map((t, i) => (i === 4 ? { ...t, of: { assembly: '@city' } } : t)) }
    expect(refusal(() => writeScene(deep, block))).toEqual({ code: 'engine/bad-scene', ids: ['@city'], values: { rule: 'assembly', at: '/assemblies/0' } })
  })

  it('refuses an assembly that places itself', () => {
    const { scene, block } = base()
    const loop = scene.assemblies.map((a, i) => (i === 0 ? { ...a, instances: [{ ...a.instances[0]!, of: { assembly: '@tower' } }] } : a))
    expect(refusal(() => writeScene({ ...scene, assemblies: loop }, block)).values).toEqual({ rule: 'assembly', at: '/assemblies/0' })
  })

  it('checks the rules on the object, not only on a file', () => {
    const { scene, block } = base()
    expect(() => checkScene(scene, block)).not.toThrow()
    expect(refusal(() => checkScene({ ...scene, version: 2 } as unknown as Scene, block))).toEqual({
      code: 'engine/wrong-version',
      ids: [],
      values: { contract: SCENE_CONTRACT, found: 2, known: SCENE_VERSION },
    })
    expect(refusal(() => checkScene({ ...(scene as unknown as Loose), contract: 'grid-layers' } as unknown as Scene, block)).values).toEqual({ rule: 'contract', at: '/contract' })
  })

  it('throws an error whose message is its code, never a sentence', () => {
    expect.assertions(2)
    const { scene, block } = base()
    try {
      writeScene({ ...scene, seed: -1 }, block)
    } catch (error) {
      expect(error).toBeInstanceOf(SceneError)
      expect((error as Error).message).toBe('engine/bad-scene')
    }
  })
})

describe('the files beside the scene', () => {
  it('names every SHA-256 the engine must be handed, with the part that needs it', () => {
    const { scene } = everyKindScene()
    expect(namedFiles(scene)).toEqual([
      { sha256: '7'.repeat(64), id: 'ground/mist/hall', name: '7'.repeat(64) },
      { sha256: '9'.repeat(64), id: 'site/scan/garden', name: '9'.repeat(64) },
      { sha256: 'd'.repeat(64), id: 'ground/object/sofa', name: 'models/sofa.fbx' },
      { sha256: 'e'.repeat(64), id: 'bricks.png', name: 'textures/bricks.png' },
    ])
  })
})

/**
 * The places two readings of one scene differ: numbers at 32 bits unless the contract stores
 * 64 (the origin, recipe and pattern settings, line drawings' paper numbers), whole numbers
 * exactly, and a missing field the same as null.
 */
function differences(a: unknown, b: unknown, path: string): string[] {
  if (typeof a === 'number' && typeof b === 'number') {
    if (Number.isInteger(a) && Number.isInteger(b)) return a === b ? [] : [`${path}: ${a} ≠ ${b}`]
    if (wide(path)) return a === b ? [] : [`${path}: ${a} ≠ ${b}`]
    return Math.fround(a) === Math.fround(b) ? [] : [`${path}: ${a} ≠ ${b}`]
  }
  if ((a ?? null) === null && (b ?? null) === null) return []
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return [`${path}: ${a.length} items ≠ ${b.length}`]
    return a.flatMap((x, i) => differences(x, b[i], `${path}/${i}`))
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])]
    return keys.flatMap((k) => differences((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${path}/${k}`))
  }
  return a === b ? [] : [`${path}: ${String(a)} ≠ ${String(b)}`]
}

/** Where the contract stores 64-bit numbers. */
function wide(path: string): boolean {
  if (/\/graph\/nodes\/\d+\/params\/[^/]+\/\d+$/.test(path)) return false
  return /^\/origin\/|^\/lineScene\/origin\/|\/params\/|^\/lineScene\/curves\/\d+\/(axis|from|to)|^\/lineAsk\/lift\/|^\/lines\/|^\/engineError\//.test(path)
}
