/**
 * LIN-0: the line crate's WebAssembly file, loaded as grid-aec loads it, gives the same bytes as
 * the native build: the cases worked out by hand in `engine/crates/grid-lines/tests/fixtures/
 * known.json`, and the BLAKE3 of every drawing of the probe's buildings in `probe.json`, which the
 * native build wrote and checks on every system.
 *
 * The file is built in CI (`.github/workflows/lines.yml`) and never committed. These tests load
 * only the file GRID_LINES_WASM names, as CI and the release name the one they have just built:
 * a file left in `engine/target` by an earlier build may be older than the crate, so it is never
 * picked up on its own, and without the name the tests skip. GRID_REQUIRE_LINES_WASM=1, as CI
 * sets it, makes a missing name or file fail. GRID_LINES_TIMES=1 prints the file's size, how long
 * it takes to load, and how long each drawing takes.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { blake3Hex } from '../../recipes/blake3'
import { SceneError, writeLineScene } from '../../picture/contracts/scene'
import type { EngineError, LineAsk, LineScene, Lines } from '../../picture/contracts/scene'
import { loadLines } from '../load'
import { building } from './buildings'

declare const WebAssembly: {
  Module: {
    new (bytes: Uint8Array): object
    imports(module: object): { module: string; name: string; kind: string }[]
    exports(module: object): { name: string; kind: string }[]
    customSections(module: object, name: string): ArrayBuffer[]
  }
}

const ROOT = resolve(__dirname, '../../../../..')
const FIXTURES = join(ROOT, 'engine/crates/grid-lines/tests/fixtures')
const NAMED = process.env['GRID_LINES_WASM'] ?? ''
const FILE = NAMED === '' ? undefined : resolve(ROOT, NAMED)
const REQUIRED = process.env['GRID_REQUIRE_LINES_WASM'] === '1'
const TIMES = process.env['GRID_LINES_TIMES'] === '1'
/** The file under test, read once, so a build during the run cannot mix two files. */
const BYTES = FILE !== undefined && existsSync(FILE) ? new Uint8Array(readFileSync(FILE)) : undefined
const BUILT = BYTES !== undefined
const file = (): Uint8Array => BYTES!

interface Known {
  readonly cases: readonly {
    readonly name: string
    readonly scene: LineScene
    readonly ask: LineAsk
    readonly lines?: Lines
    readonly error?: EngineError
  }[]
}

interface Probe {
  readonly buildings: Readonly<Record<string, { floors: number; nx: number; ny: number; views: string[] }>>
  readonly views: Readonly<Record<string, LineAsk>>
  readonly answers: Readonly<Record<string, { faces: number; lines: number; bytes: number; blake3: string }>>
}

const read = <T>(name: string): T => JSON.parse(readFileSync(join(FIXTURES, name), 'utf8')) as T
const decoder = new TextDecoder()

/** Reads unsigned LEB128 numbers from `u`, starting at `at`. */
function reader(u: Uint8Array, at = 0): { leb: () => number; at: () => number; skip: (n: number) => void; byte: () => number } {
  let i = at
  return {
    leb: () => {
      let value = 0
      let shift = 0
      let byte: number
      do {
        byte = u[i++]!
        value += (byte & 0x7f) * 2 ** shift
        shift += 7
      } while (byte & 0x80)
      return value
    },
    at: () => i,
    skip: (n) => {
      i += n
    },
    byte: () => u[i++]!,
  }
}

/** The flags of each memory the file defines: bit 1 set is a shared memory. */
function memoryFlags(bytes: Uint8Array): number[] {
  const r = reader(bytes, 8)
  while (r.at() < bytes.length) {
    const id = r.byte()
    const size = r.leb()
    const end = r.at() + size
    if (id === 5) {
      const flags: number[] = []
      for (let n = r.leb(); n > 0; n--) {
        const flag = r.byte()
        flags.push(flag)
        r.leb()
        if (flag & 1) r.leb()
      }
      return flags
    }
    r.skip(end - r.at())
  }
  return []
}

/** The feature names in the file's `target_features` section, each with its `+` or `-`; none when the file was stripped of it. */
function features(bytes: Uint8Array): string[] {
  const sections = WebAssembly.Module.customSections(new WebAssembly.Module(bytes), 'target_features')
  if (sections.length === 0) return []
  const u = new Uint8Array(sections[0]!)
  const { leb, byte, at, skip } = reader(u)
  const found: string[] = []
  for (let n = leb(); n > 0; n--) {
    const prefix = String.fromCharCode(byte())
    const length = leb()
    found.push(prefix + decoder.decode(u.subarray(at(), at() + length)))
    skip(length)
  }
  return found
}

async function refusal(run: () => Promise<unknown>): Promise<EngineError> {
  try {
    await run()
  } catch (error) {
    if (error instanceof SceneError) {
      expect(error.message).toBe(error.code)
      return { code: error.code, ids: error.ids, values: error.values }
    }
    throw error
  }
  throw new Error('not refused')
}

const TITLE = BUILT ? 'the line crate built to WebAssembly' : 'the line crate built to WebAssembly (skipped: GRID_LINES_WASM names no built file)'

describe(TITLE, () => {
  it('is named and built when CI asks for it', () => {
    if (!REQUIRED) return
    expect(FILE, 'GRID_LINES_WASM').toBeDefined()
    expect(BUILT, FILE).toBe(true)
  })

  it.skipIf(!BUILT)('imports nothing, and exports its memory and the four functions of its door', () => {
    const module = new WebAssembly.Module(file())
    expect(WebAssembly.Module.imports(module)).toEqual([])
    expect(
      WebAssembly.Module.exports(module)
        .map((e) => `${e.kind} ${e.name}`)
        .sort()
    ).toEqual(['function grid_lines_draw', 'function grid_lines_input', 'function grid_lines_output', 'function grid_lines_output_length', 'memory memory'])
  })

  // The crate will not compile with relaxed SIMD or atomics (src/lib.rs): that is the guard. The
  // file CI builds is stripped and keeps no features section, so here only its memory can be
  // read, and must not be shared; an unstripped file's features are read too.
  it.skipIf(!BUILT)('uses no relaxed SIMD and no shared-memory threads', () => {
    const bytes = file()
    for (const feature of features(bytes)) expect(feature).not.toMatch(/^\+(relaxed-simd|atomics|shared-mem)$/)
    const memories = memoryFlags(bytes)
    expect(memories).toHaveLength(1)
    expect(memories[0]! & 2).toBe(0)
  })

  it.skipIf(!BUILT)('draws every case worked out by hand, and refuses as the native build does', async () => {
    const drawer = await loadLines(file())
    const known = read<Known>('known.json')
    expect(known.cases.length).toBeGreaterThanOrEqual(8)
    for (const c of known.cases) {
      const draw = (): Promise<Uint8Array> => drawer.draw(JSON.stringify(c.scene), JSON.stringify(c.ask))
      if (c.error !== undefined) {
        expect(await refusal(draw), c.name).toEqual(c.error)
      } else {
        expect(JSON.parse(decoder.decode(await draw())), c.name).toEqual(c.lines)
      }
    }
  })

  it.skipIf(!BUILT)('answers the contract as a line drawer, and keeps drawing after a refusal', async () => {
    const drawer = await loadLines(file())
    const [box] = read<Known>('known.json').cases
    const perspective: LineAsk = { ...box!.ask, kind: 'perspective' }
    expect(await refusal(() => drawer.lines(box!.scene, perspective))).toEqual({
      code: 'lines/not-built',
      ids: [],
      values: { kind: 'perspective' },
    })
    expect(await drawer.lines(box!.scene, box!.ask)).toEqual(box!.lines)
    // A part lifted out of reach would make an infinity: refused, naming the part, never drawn.
    const lifted: LineAsk = { ...box!.ask, kind: 'exploded', lift: { 'site/item/box': 1e308 } }
    expect(await refusal(() => drawer.lines(box!.scene, lifted))).toEqual({ code: 'lines/not-finite', ids: ['site/item/box'], values: {} })
    expect(await drawer.lines(box!.scene, box!.ask)).toEqual(box!.lines)
  })

  it.skipIf(!BUILT)(
    "draws the probe's buildings to the bytes the native build gave",
    async () => {
      const bytes = file()
      const started = performance.now()
      const drawer = await loadLines(bytes)
      const loaded = performance.now() - started
      if (TIMES) console.log(`grid_lines.wasm: ${bytes.length} bytes, compiled and ready in ${loaded.toFixed(1)} ms`)
      const probe = read<Probe>('probe.json')
      let checked = 0
      for (const [name, b] of Object.entries(probe.buildings)) {
        const scene = building(b.floors, b.nx, b.ny)
        const json = writeLineScene(scene)
        if (TIMES) console.log(`${name}: ${scene.faces.length} faces, ${json.length} bytes of JSON`)
        for (const view of b.views) {
          const ask = JSON.stringify(probe.views[view])
          const start = performance.now()
          const drawn = await drawer.draw(json, ask)
          const took = performance.now() - start
          const answer = {
            faces: scene.faces.length,
            lines: (JSON.parse(decoder.decode(drawn)) as Lines).lines.length,
            bytes: drawn.length,
            blake3: blake3Hex(drawn),
          }
          if (TIMES) console.log(`  ${view}: ${answer.lines} lines, ${took.toFixed(1)} ms`)
          expect(answer, `${name} ${view}`).toEqual(probe.answers[`${name} ${view}`])
          checked++
        }
      }
      expect(checked).toBe(14)
    },
    120_000
  )
})

describe('the file the release ships', () => {
  // The release builds the file again before it packs: with other settings it would ship a file
  // nobody checked.
  it('is built with the settings and the command of the file CI checks, and is the file tested', () => {
    const build = (workflow: string): string[] =>
      readFileSync(join(ROOT, '.github/workflows', workflow), 'utf8')
        .split('\n')
        .map((line) => line.trim().replace(/^run: /, ''))
        .filter((line) => line.startsWith('CARGO_PROFILE_RELEASE_') || line.startsWith('cargo build') || line.startsWith('GRID_LINES_WASM'))
    expect(build('lines.yml')).toHaveLength(6)
    expect(build('release.yml')).toEqual(build('lines.yml'))
  })
})
