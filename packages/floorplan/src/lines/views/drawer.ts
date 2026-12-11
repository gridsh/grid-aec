/**
 * The line crate drawing on the calling thread, for the drawings Grid makes as pure functions.
 *
 * `load.ts` compiles the crate's WebAssembly file the way a page wants it, waiting for it. A
 * drawing of the construction set is a pure function that returns its picture, so here the file
 * is compiled on the calling thread when it first draws (`new WebAssembly.Module`, which Node
 * and a page's worker allow for a file of this size) and each drawing is answered before the call
 * returns. The door is the same four functions; a refusal is thrown as a `SceneError` whose
 * message is its code, and a trap (a fault of the crate, never of the scene) leaves the next
 * drawing a fresh instance.
 *
 * The drawer is handed to each drawing that is to use it, as an option, by a caller that can
 * read the file: the core reads no file and keeps no drawer of its own.
 */
import { SceneError, writeLineScene } from '../../picture/contracts/scene'
import type { EngineError, LineAsk, LineScene, Lines } from '../../picture/contracts/scene'

/** What a drawing throws when the crate or the scene's contract refuses it, for a caller to tell from a fault. */
export { SceneError }

// The part of the WebAssembly global this module uses; the package is typed without the
// browser's library, and Node's types leave WebAssembly out.
interface WasmModule {
  readonly __brand?: 'WebAssembly.Module'
}
interface WasmInstance {
  readonly exports: unknown
}
declare const WebAssembly: {
  Module: new (bytes: Uint8Array) => WasmModule
  Instance: new (module: WasmModule, imports: Record<string, never>) => WasmInstance
  RuntimeError: new () => Error
}

interface LinesExports {
  readonly memory: { readonly buffer: ArrayBuffer }
  grid_lines_input(length: number): number
  grid_lines_draw(sceneLength: number, askLength: number): number
  grid_lines_output(): number
  grid_lines_output_length(): number
}

/** The line crate, answering on the calling thread. */
export interface SyncLines {
  /** The lines of a view of a line scene: the scene is held to its contract first. */
  lines(scene: LineScene, ask: LineAsk): Lines
  /** The answer's JSON bytes from a line scene's JSON and an ask's JSON. */
  draw(sceneJson: Uint8Array | string, askJson: Uint8Array | string): Uint8Array
}

const encoder = new TextEncoder()
const decoder = new TextDecoder()
const bytesOf = (text: Uint8Array | string): Uint8Array => (typeof text === 'string' ? encoder.encode(text) : text)

/** A scene written once, however many views of it are drawn. */
const written = new WeakMap<LineScene, Uint8Array>()

/** A drawer for the crate's file that answers on the calling thread, compiled when it first draws. */
export function linesFromFile(file: Uint8Array): SyncLines {
  // Compiled at the first drawing, so a run that draws no view pays nothing for it.
  let compiled: WasmModule | undefined
  const moduleOf = (): WasmModule => (compiled ??= new WebAssembly.Module(file))
  let live: LinesExports | undefined
  const instance = (): LinesExports => {
    live ??= new WebAssembly.Instance(moduleOf(), {}).exports as LinesExports
    return live
  }

  function draw(sceneJson: Uint8Array | string, askJson: Uint8Array | string): Uint8Array {
    const scene = bytesOf(sceneJson)
    const ask = bytesOf(askJson)
    const crate = instance()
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
    lines(scene: LineScene, ask: LineAsk): Lines {
      let json = written.get(scene)
      if (json === undefined) {
        json = encoder.encode(writeLineScene(scene))
        written.set(scene, json)
      }
      return JSON.parse(decoder.decode(draw(json, JSON.stringify(ask)))) as Lines
    },
  }
}
