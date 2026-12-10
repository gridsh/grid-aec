/**
 * The line crate, loaded from its WebAssembly file: a 3D shape of the building in, the exact
 * lines of a drawing out.
 *
 * The file is built from `engine/crates/grid-lines` in CI and shipped with grid-aec, so nobody who
 * installs Grid needs Rust. It imports nothing and exports four functions and its memory: the
 * line scene's JSON and the ask's go in together, and the answer comes back as the lines' JSON or
 * a refusal's (`{ code, ids, values }`), which is thrown here as a `SceneError`. Its message is the
 * code; the sentence is the caller's to write.
 *
 * Reading the file is left to the caller, so this module runs anywhere a `WebAssembly` global
 * does: give `loadLines` the file's bytes.
 */
import { SceneError, writeLineScene } from '../picture/contracts/scene'
import type { EngineError, LineAsk, LineDrawer, LineScene, Lines } from '../picture/contracts/scene'

// The part of the WebAssembly global this module uses. The package is typed without the
// browser's library, and Node's types leave WebAssembly out.
interface WasmModule {
  readonly __brand?: 'WebAssembly.Module'
}
interface WasmInstance {
  readonly exports: unknown
}
declare const WebAssembly: {
  compile(bytes: Uint8Array): Promise<WasmModule>
  instantiate(module: WasmModule, imports: Record<string, never>): Promise<WasmInstance>
  RuntimeError: new () => Error
}

/** The file's name in grid-aec's package, beside its JavaScript. */
export const LINES_WASM = 'grid-lines.wasm'

/** What the file exports, by name. */
interface LinesExports {
  readonly memory: { readonly buffer: ArrayBuffer }
  grid_lines_input(length: number): number
  grid_lines_draw(sceneLength: number, askLength: number): number
  grid_lines_output(): number
  grid_lines_output_length(): number
}

/** The line crate, ready to draw. A drawing runs on the calling thread, one at a time. */
export interface LoadedLines extends LineDrawer {
  /** The lines of the ask, from a line scene's JSON and an ask's JSON: the answer's JSON bytes. */
  draw(sceneJson: Uint8Array | string, askJson: Uint8Array | string): Promise<Uint8Array>
}

const encoder = new TextEncoder()
const decoder = new TextDecoder()

const bytesOf = (text: Uint8Array | string): Uint8Array => (typeof text === 'string' ? encoder.encode(text) : text)

/**
 * Compiles the line crate's file once and gives a drawer. A drawing that traps (a bug in the
 * crate, never in the scene) throws the trap on, and the next drawing starts from a fresh
 * instance, so one failure leaves nothing behind.
 */
export async function loadLines(file: Uint8Array | ArrayBuffer): Promise<LoadedLines> {
  const module = await WebAssembly.compile(file instanceof Uint8Array ? file : new Uint8Array(file))
  let live: LinesExports | undefined
  const instance = async (): Promise<LinesExports> => {
    live ??= (await WebAssembly.instantiate(module, {})).exports as LinesExports
    return live
  }

  async function draw(sceneJson: Uint8Array | string, askJson: Uint8Array | string): Promise<Uint8Array> {
    const scene = bytesOf(sceneJson)
    const ask = bytesOf(askJson)
    const crate = await instance()
    try {
      // Pointers and lengths are 32-bit and unsigned: `>>> 0` reads them so past 2 GiB.
      const at = crate.grid_lines_input(scene.length + ask.length) >>> 0
      const input = new Uint8Array(crate.memory.buffer, at, scene.length + ask.length)
      input.set(scene)
      input.set(ask, scene.length)
      const refused = crate.grid_lines_draw(scene.length, ask.length)
      const from = crate.grid_lines_output() >>> 0
      const length = crate.grid_lines_output_length() >>> 0
      const output = new Uint8Array(crate.memory.buffer, from, length).slice()
      if (refused !== 0) {
        const error = JSON.parse(decoder.decode(output)) as EngineError
        throw new SceneError(error.code, error.ids, error.values)
      }
      return output
    } catch (error) {
      if (error instanceof WebAssembly.RuntimeError) live = undefined
      throw error
    }
  }

  return {
    draw,
    async lines(scene: LineScene, ask: LineAsk): Promise<Lines> {
      const answer = await draw(writeLineScene(scene), JSON.stringify(ask))
      return JSON.parse(decoder.decode(answer)) as Lines
    },
  }
}
