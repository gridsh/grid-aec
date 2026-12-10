/**
 * The scene (CON-1): everything the engine needs to film, made from the plan, its set and its
 * look, and handed to the engine as one `.gridscene` file; the line scene line drawings are made
 * from, with what is asked of them and what they answer; and the error every engine call may
 * fail with. TypeScript is the source of truth: the engine's Rust crate
 * (`engine/crates/grid-scene`) mirrors every type here field for field, and holds a scene to the
 * same rules in the same order, so the two refuse one fault with one code, rule and place.
 *
 * Lengths are metres, kept at 32 bits relative to a 64-bit `origin`; Z is up; angles are
 * radians; a transform is three rows of four, the last column its translation; colours are
 * linear, Rec.709 primaries; brightness is photometric. Every part is named by an id path, and
 * its 64-bit id is the first 8 bytes of BLAKE3 of the path, little-endian. Every list is in the
 * byte order of its ids' UTF-8, and every object is written with its keys in that order, so one
 * plan gives one scene, byte for byte.
 *
 * The container: 8 bytes `GRIDSCN1`; the JSON's length, a 32-bit little-endian whole number and a
 * multiple of 16; a 32-bit zero; the JSON, padded with spaces to that length; then the binary
 * block the JSON's buffers point into (`engine/crates/grid-scene/README.md`).
 */
import { z } from 'zod'
import { blake3 } from '../../recipes/blake3'

/** The first 8 bytes of a scene file. */
export const SCENE_MAGIC = 'GRIDSCN1'
export const SCENE_CONTRACT = 'grid-scene'
export const SCENE_VERSION = 1
export const LINE_SCENE_CONTRACT = 'grid-line-scene'
export const LINE_SCENE_VERSION = 1

/** A scene or line scene broke one of the contract's rules; `values.rule` says which. */
export const BAD_SCENE = 'engine/bad-scene'
/** A contract's version the reader does not know. */
export const WRONG_VERSION = 'engine/wrong-version'
/** A file the scene names was not handed over. */
export const MISSING_FILE = 'engine/missing-file'

/** The largest seed number and the largest micrometre: 2^53 − 1, the largest whole number a number holds exactly. */
const LARGEST = Number.MAX_SAFE_INTEGER

// ── The scene ──────────────────────────────────────────────────────────────────────────────────

/** x and y of the plan, or u and v. */
export type Vec2 = readonly [number, number]
/** x and y of the plan, z up from the ground floor's floor level. */
export type Vec3 = readonly [number, number, number]
/** Three rows of four, row by row; the last column is the translation. */
export type Mat34 = readonly [number, number, number, number, number, number, number, number, number, number, number, number]
/** Linear light, Rec.709 primaries, D65 white. */
export type Rgb = readonly [number, number, number]
/** `<floor>/<kind>/<plan id>[/<part>]`; `site` is the floor of the site's parts. Inside an assembly, `@<assembly>/…`. */
export type IdPath = string

/** What one element of a buffer is. Every number is little-endian. */
export type BufferKind = 'f32' | 'f16' | 'f32x2' | 'f32x3' | 'u32' | 'u16' | 'u8'

/** A run of bytes in the binary block: where it starts, how many elements it holds (a `f32x3` element being three numbers), and what each element is. */
export interface BufferRef {
  readonly offset: number
  readonly count: number
  readonly kind: BufferKind
}

/** A stretch of a file handed over beside the scene, named by its SHA-256. */
export interface FileRef {
  readonly sha256: string
  readonly offset: number
  readonly count: number
  readonly kind: BufferKind
}

/** One setting of a recipe; numbers are kept at 64 bits. */
export type Param = boolean | number | string | readonly number[]
export type Params = Readonly<Record<string, Param>>

export interface Scene {
  readonly contract: typeof SCENE_CONTRACT
  readonly version: typeof SCENE_VERSION
  /** The SHA-256 of each thing the scene was made from. */
  readonly madeFrom: { readonly plan: string; readonly style: string | null; readonly library: string; readonly models: string }
  /** The project, for seeds. */
  readonly projectId: string
  /** A whole number from 0 to 2^53 − 1. */
  readonly seed: number
  /** Plan metres at 64 bits, added to every position to give the plan's own coordinates. */
  readonly origin: Vec3
  readonly floors: readonly SceneFloor[]
  readonly rooms: readonly SceneRoom[]
  readonly portals: readonly Portal[]
  readonly meshes: readonly Mesh[]
  readonly generators: readonly Generator[]
  readonly assemblies: readonly Assembly[]
  readonly instances: readonly Instance[]
  /** By index. */
  readonly materials: readonly Material[]
  /** By index. */
  readonly textures: readonly Texture[]
  readonly lights: readonly Light[]
  readonly circuits: readonly Circuit[]
  readonly splats: readonly Splats[]
  readonly sky: Sky
  readonly volumes: readonly Volume[]
  readonly cameras: readonly Camera[]
  readonly showings: readonly Showing[]
}

export interface SceneFloor {
  readonly id: IdPath
  readonly planId: string
  /** Metres above the ground floor's floor level. */
  readonly level: number
  readonly clearHeight: number
}

export interface SceneRoom {
  readonly id: IdPath
  readonly planId: string
  /** One of Grid's words for a room's use. */
  readonly use: string
  readonly floor: IdPath
  /** The outer ring, then any holes, in the plan's x and y. */
  readonly outline: readonly (readonly Vec2[])[]
  readonly base: number
  readonly top: number
  /** The circuits of its lamps, in order. */
  readonly circuits: readonly string[]
}

export type PortalKind = 'window' | 'door' | 'opening' | 'rooflight' | 'void' | 'glass-wall'

/** A hole light can come through. */
export interface Portal {
  readonly id: IdPath
  readonly kind: PortalKind
  /** The room on each side, or null for outside. */
  readonly sides: readonly [IdPath | null, IdPath | null]
  /** A flat polygon whose corners turn anticlockwise when looked at from the first side. */
  readonly outline: readonly Vec3[]
  /** 0 shut and opaque, 1 fully open; glass counts as open. */
  readonly open: number
  readonly transmission: Rgb
}

export type MeshAttribute = 'cavity' | 'edgeDistance' | 'heightAboveGround' | 'rainExposure'

/** Triangles. */
export interface Mesh {
  readonly id: IdPath
  /** `f32x3`. */
  readonly positions: BufferRef
  /** One `f32x3` a corner, or null for a part with no curved face. */
  readonly normals: BufferRef | null
  /** Metres along and up the face from its set-out point: one `f32x2` a corner. */
  readonly uv: BufferRef
  /** Three corners a triangle: `u32` or `u16`. */
  readonly indices: BufferRef
  /** One material index a triangle: `u32`, `u16` or `u8`. */
  readonly triangleMaterials: BufferRef
  /** Closed and facing out. */
  readonly closed: boolean
  /** Metres of edge rounding in shading; 0 is sharp. */
  readonly edgeRadius: number
  /** Parts in one group round across their joins. */
  readonly bevelGroup: string | null
  /** Facts of the building at each corner: one `f32` a corner. */
  readonly attributes: Readonly<Partial<Record<MeshAttribute, BufferRef>>>
}

/** A shape made from a recipe of the library. */
export interface Generator {
  readonly id: IdPath
  readonly recipe: string
  readonly recipeVersion: number
  /** Which of the family's designs: a seed from 0 to 2^53 − 1. */
  readonly design: number
  readonly params: Params
  /** The recipe's slots, each to a material index. */
  readonly materials: Readonly<Record<string, number>>
  /** The largest face, in metres. */
  readonly faceSize: number
}

/** Things placed together many times. Every id inside begins with the assembly's id and `/`. */
export interface Assembly {
  /** Begins with `@`. */
  readonly id: IdPath
  readonly instances: readonly Instance[]
  readonly lights: readonly Light[]
  readonly rooms: readonly SceneRoom[]
  readonly portals: readonly Portal[]
}

/** What makes one copy of an assembly itself. */
export interface CopyOf {
  /** Local id to this copy's own id. */
  readonly names: Readonly<Record<IdPath, IdPath>>
  /** Local ids this copy does not have, in order. */
  readonly without: readonly IdPath[]
  /** Recipe settings for this copy alone, by local id. */
  readonly params: Readonly<Record<IdPath, Params>>
}

/** What a placing places: a mesh, a generator or an assembly of the scene, or a model file. */
export type InstanceOf =
  | { readonly mesh: IdPath }
  | { readonly generator: IdPath }
  | { readonly assembly: IdPath }
  | { readonly model: string; readonly sha256: string }

export interface Instance {
  readonly id: IdPath
  readonly of: InstanceOf
  readonly transform: Mat34
  /** For a placing of an assembly, and only for one. */
  readonly copy: CopyOf | null
  readonly room: IdPath | null
  /** `set` for a part the set added: never measured. */
  readonly source: 'plan' | 'set'
  /** The circuit that dims what glows on it. */
  readonly circuit: string | null
  readonly visible: { readonly camera: boolean; readonly light: boolean; readonly reflection: boolean }
  /** Material swaps for this copy alone: slot to material index. */
  readonly swap: Readonly<Record<string, number>>
  /** A shadow catcher for photographs. */
  readonly catcher: boolean
}

/** Lamps switched together. */
export interface Circuit {
  readonly id: string
  readonly name: string
  readonly room: IdPath | null
  readonly group: string
  /** 0 off to 1 full. */
  readonly level: number
}

/** A scan of a real place. */
export interface Splats {
  readonly id: IdPath
  readonly sha256: string
  readonly transform: Mat34
  /** Closed meshes whose inside is cleared of the scan, in order. */
  readonly clear: readonly IdPath[]
}

/** One node of a material's pattern graph; numbers are kept at 64 bits, colours at 32. */
export interface PatternNode {
  readonly id: string
  readonly kind: string
  readonly params: Readonly<Record<string, number | string | Rgb>>
  /** Each a port written `node.port`. */
  readonly inputs: Readonly<Record<string, string>>
}

/** One graph for each material, worked out once at each hit. */
export interface PatternGraph {
  /** In order of id. */
  readonly nodes: readonly PatternNode[]
  /** Named outputs, each a port written `node.port`. */
  readonly outputs: Readonly<Record<string, string>>
}

export type ColourInput =
  | { readonly rgb: Rgb }
  | { readonly texture: number; readonly tint: Rgb }
  | { readonly graph: string; readonly tint: Rgb }

/** One value, or a texture or graph output from `low` at 0 to `high` at 1. */
export type ValueInput =
  | { readonly value: number }
  | { readonly texture: number; readonly low: number; readonly high: number }
  | { readonly graph: string; readonly low: number; readonly high: number }

export interface MaterialLayer {
  readonly kind: 'wear' | 'dirt' | 'wet'
  readonly amount: number
  readonly mask: ValueInput
  readonly base: ColourInput | null
  readonly roughness: ValueInput | null
}

/** A material, its surface's fields named as the OpenPBR specification names them. */
export interface Material {
  readonly id: string
  /** The finish's own words from the plan. */
  readonly finish: string | null
  readonly graph: PatternGraph | null
  /** Mixed with each part's id, so each brick and board differs. */
  readonly seed: number
  /** Metres for one unit of the graph. */
  readonly scale: number
  readonly layers: readonly MaterialLayer[]
  readonly base: ColourInput
  readonly roughness: ValueInput
  readonly metal: number
  readonly anisotropy: number
  /** Radians from u, when the graph gives no direction. */
  readonly grain: number
  readonly ior: number
  readonly coat: number
  readonly coatRoughness: number
  readonly coatDarkening: number
  readonly fuzz: number
  readonly fuzzColour: Rgb
  readonly fuzzRoughness: number
  /** Nanometres, and the film's index of refraction. */
  readonly thinFilm: { readonly thickness: number; readonly ior: number } | null
  readonly transmission: number
  /** A sheet rather than a solid. */
  readonly thin: boolean
  /** How many sheets of glass a thin pane has, from 1 to 3. */
  readonly panes: number
  /** The whole pane's light transmittance at normal incidence, as its maker states it. */
  readonly visibleTransmittance: number | null
  /** The whole pane's light reflectance at normal incidence, as its maker states it. */
  readonly visibleReflectance: number | null
  readonly coated: boolean
  readonly translucent: number
  /** What solid glass or water takes from the light over each metre it travels. */
  readonly absorption: Rgb
  readonly opacity: ValueInput
  /** A texture index. */
  readonly normalMap: number | null
  /** Shaded relief: 0 to 1 across, and metres deep. */
  readonly relief: { readonly height: ValueInput; readonly depth: number } | null
  /** cd/m² where the colour is white. */
  readonly glow: { readonly colour: ColourInput; readonly cd: number } | null
  readonly layout: { readonly kind: 'box' | 'uv' | 'set-out'; readonly turn: number; readonly vary: number }
}

export interface Texture {
  readonly name: string
  /** Of its pixels or its file. */
  readonly sha256: string
  /** In the block (`width × height × channels` numbers), or a PNG, JPEG or WebP handed over beside the scene. */
  readonly data: { readonly pixels: BufferRef } | { readonly file: string }
  readonly width: number
  readonly height: number
  /** 1, 3 or 4. */
  readonly channels: number
  readonly space: 'srgb' | 'linear'
  /** Metres one repeat covers, across and up. */
  readonly metres: Vec2
}

interface LightBase {
  readonly id: IdPath
  readonly circuit: string
  readonly lumens: number
  readonly colour: Rgb
}

/** A lamp, its shape by `kind`. A pattern's candela are `vertical × horizontal` `f32` numbers. */
export type Light = LightBase &
  (
    | { readonly kind: 'sphere'; readonly at: Vec3; readonly radius: number }
    | { readonly kind: 'spot'; readonly at: Vec3; readonly toward: Vec3; readonly radius: number; readonly angle: number; readonly soft: number }
    | { readonly kind: 'panel'; readonly transform: Mat34; readonly width: number; readonly depth: number; readonly spread: number }
    | { readonly kind: 'pattern'; readonly at: Vec3; readonly transform: Mat34; readonly radius: number; readonly candela: BufferRef; readonly vertical: number; readonly horizontal: number }
  )

/** The shape and colour of a computed sky, never its brightness. */
export type SkyModel =
  | { readonly kind: 'multiple-scattering' }
  | { readonly kind: 'hosek-wilkie' }
  | { readonly kind: 'cie'; readonly type: number }
  | { readonly kind: 'perez'; readonly epsilon: number; readonly delta: number }

export interface Sky {
  readonly kind: 'computed' | 'picture' | 'plain'
  readonly model: SkyModel
  readonly sunToward: Vec3
  /** Direct normal illuminance, lux. */
  readonly sunLux: number
  readonly sunColour: Rgb
  /** Radians across. */
  readonly sunSize: number
  /** Diffuse horizontal illuminance, lux, the sun left out. */
  readonly skyLux: number
  readonly haze: number
  /** A texture index. */
  readonly picture: number | null
  readonly ground: Rgb
  readonly stars: boolean
  readonly cloudCover: number
  readonly moon: { readonly toward: Vec3; readonly lux: number; readonly phase: number } | null
}

/** Mist, smoke and fog. A grid has one value a cell, x fastest. */
export interface Volume {
  readonly id: IdPath
  readonly shape: { readonly box: readonly [Vec3, Vec3] } | { readonly mesh: IdPath } | { readonly height: number; readonly falloff: number }
  /** 1/m. */
  readonly density: number
  readonly albedo: Rgb
  readonly forward: number
  readonly grid: { readonly cells: Vec3; readonly box: readonly [Vec3, Vec3]; readonly density: FileRef; readonly temperature: FileRef | null } | null
}

export interface Camera {
  readonly id: string
  readonly kind: 'perspective' | 'parallel' | 'around'
  readonly position: Vec3
  readonly direction: Vec3
  readonly up: Vec3
  /** Millimetres, the picture's long side spanning 36. */
  readonly focalLength: number
  readonly shift: Vec2
  readonly projection: { readonly kind: 'perspective' } | { readonly kind: 'pannini'; readonly d: number }
  /** How upright vertical lines are kept: at 1 they stay upright, at 0 they converge as they would. */
  readonly verticals: number
  /** For a parallel camera, how many metres wide the picture is. */
  readonly span: number
  readonly focus: number
  /** f-number; 0 is sharp everywhere. */
  readonly aperture: number
  readonly near: number
  readonly width: number
  readonly height: number
  /** Exposure value at ISO 100, or null for Grid to choose. */
  readonly exposure: number | null
  readonly showing: string | null
  readonly cutFloor: string | null
}

/** What shows in which picture. */
export interface Showing {
  readonly id: string
  readonly hide: readonly IdPath[]
  /** The only parts shown, or null for all. */
  readonly only: readonly IdPath[] | null
}

// ── The line scene, and what is asked of line drawings ─────────────────────────────────────────

export type Phase = 'existing' | 'demolished' | 'new'

/** The building as flat faces, every point in whole micrometres from `origin`. */
export interface LineScene {
  readonly contract: typeof LINE_SCENE_CONTRACT
  readonly version: typeof LINE_SCENE_VERSION
  readonly origin: Vec3
  /** In order of part; a part may have several. */
  readonly faces: readonly LineFace[]
  readonly curves: readonly LineCurve[]
}

export interface LineFace {
  readonly part: IdPath
  /** What the drawing's look keys its pens on: wall, slab, roof, glass, figure and so on. */
  readonly kind: string
  readonly material: string | null
  readonly phase: Phase
  /** The outer ring, then any holes; every point on one plane. */
  readonly rings: readonly (readonly Vec3[])[]
}

/** A curved face Grid knows exactly: micrometres, a unit axis, and radians of the turn it covers. */
export interface LineCurve {
  readonly part: IdPath
  readonly kind: 'cylinder' | 'sphere' | 'vault'
  readonly centre: Vec3
  readonly axis: Vec3
  readonly radius: number
  readonly from: number
  readonly to: number
  readonly height: number
}

export type LineKind = 'plan' | 'elevation' | 'section' | 'axonometric' | 'plan-oblique' | 'elevation-oblique' | 'perspective' | 'section-perspective' | 'exploded'
/** `figure` is only ever in an answer. */
export type LineShow = 'outline' | 'crease' | 'border' | 'material' | 'crossing' | 'cut' | 'shadow' | 'glazing' | 'hidden' | 'figure'
export type FigurePose = 'stand' | 'walk' | 'sit' | 'lean' | 'reach' | 'talk' | 'climb' | 'push' | 'wheelchair'

export interface FigureWish {
  /** A room or place by name. */
  readonly place: string
  readonly activity: FigurePose
  readonly count: number
  readonly facing: string | null
}

/** What is asked of the line crate. */
export interface LineAsk {
  readonly camera: Camera
  readonly kind: LineKind
  readonly cut: { readonly point: Vec3; readonly toward: Vec3 } | null
  /** Metres each part is lifted by, for exploded views. */
  readonly lift: Readonly<Record<IdPath, number>>
  readonly sun: Vec3 | null
  /** Left out, every kind but hidden lines. */
  readonly show?: readonly LineShow[]
  /** Scale figures; left without `wish`, the rooms' uses alone say where they go. */
  readonly figures: { readonly treatment: 'white' | 'tone' | 'line'; readonly seed: number; readonly density: number; readonly wish?: readonly FigureWish[] } | null
}

/** A curve as a conic arc on paper, from `start` to `end`, counter-clockwise. */
export interface ConicArc {
  readonly centre: Vec2
  readonly axes: readonly [Vec2, Vec2]
  readonly start: number
  readonly end: number
}

export interface Line {
  readonly part: IdPath
  readonly kind: LineShow
  readonly depth: number
  readonly points: readonly Vec2[]
  readonly arc: ConicArc | null
  /** How many faces hide it; 0 is seen. */
  readonly qi: number
  readonly hiddenBy: readonly IdPath[]
  readonly behindGlass: boolean
}

/** A region of paper, clipped to what is seen of the face. */
export interface Fill {
  readonly part: IdPath
  readonly kind: 'cut' | 'shadow' | 'pattern' | 'tone' | 'figure'
  readonly material: string | null
  readonly rings: readonly (readonly Vec2[])[]
}

/**
 * What the line crate answers: millimetres on paper at 1:1 for a parallel drawing, a share of the
 * width for a perspective; sorted, so one ask gives the same bytes on every system.
 */
export interface Lines {
  readonly lines: readonly Line[]
  readonly fills: readonly Fill[]
  /** Where a label for each part may go, and how much of the part is seen. */
  readonly anchors: Readonly<Record<IdPath, { readonly at: Vec2; readonly seen: number }>>
}

/** What the line crate offers. It answers later: a big drawing is split between several workers. */
export interface LineDrawer {
  lines(scene: LineScene, ask: LineAsk): Promise<Lines>
}

// ── Errors ─────────────────────────────────────────────────────────────────────────────────────

/** What every engine call may fail with: a code, the ids it concerns, and values. TypeScript turns the code into a sentence. */
export interface EngineError {
  readonly code: string
  readonly ids: readonly IdPath[]
  readonly values: Readonly<Record<string, string | number>>
}

/** An `EngineError` thrown. Its message is its code, never a sentence. */
export class SceneError extends Error implements EngineError {
  readonly code: string
  readonly ids: readonly IdPath[]
  readonly values: Readonly<Record<string, string | number>>

  constructor(code: string, ids: readonly IdPath[], values: Readonly<Record<string, string | number>>) {
    super(code)
    this.name = 'SceneError'
    this.code = code
    this.ids = ids
    this.values = values
  }
}

/** The rule a refused scene broke: the value of `values.rule`. */
export type SceneRule =
  | 'container'
  | 'json'
  | 'contract'
  | 'shape'
  | 'finite'
  | 'range'
  | 'id'
  | 'order'
  | 'id-clash'
  | 'buffer'
  | 'index'
  | 'zero-area'
  | 'zero-scale'
  | 'reference'
  | 'assembly'

const escape = (part: string): string => part.replace(/~/g, '~0').replace(/\//g, '~1')
const pointer = (path: readonly string[]): string => path.map((part) => `/${escape(part)}`).join('')

function fail(rule: SceneRule, at: string, ids: readonly string[], more: Readonly<Record<string, string | number>> = {}): SceneError {
  return new SceneError(BAD_SCENE, ids, { rule, at, ...more })
}

function refused(rule: SceneRule, ids: readonly string[] = []): SceneError {
  return new SceneError(BAD_SCENE, ids, { rule })
}

// ── The binary block ───────────────────────────────────────────────────────────────────────────

const NUMBER_BYTES: Readonly<Record<BufferKind, number>> = { f32: 4, f16: 2, f32x2: 4, f32x3: 4, u32: 4, u16: 2, u8: 1 }
const NUMBERS: Readonly<Record<BufferKind, number>> = { f32: 1, f16: 1, f32x2: 2, f32x3: 3, u32: 1, u16: 1, u8: 1 }
const LARGEST_WHOLE: Readonly<Record<BufferKind, number>> = { f32: 0, f16: 0xffff, f32x2: 0, f32x3: 0, u32: 0xffffffff, u16: 0xffff, u8: 0xff }

/**
 * Builds a scene's binary block. Each buffer is laid at a multiple of its number size, and its
 * reference counts elements. A `f16` buffer takes each number's 16 bits as a whole number.
 */
export class SceneBlock {
  private readonly parts: { readonly offset: number; readonly kind: BufferKind; readonly values: readonly number[] }[] = []
  private length = 0

  add(kind: BufferKind, values: readonly number[]): BufferRef {
    const size = NUMBER_BYTES[kind]
    const whole = !kind.startsWith('f32')
    if (values.length % NUMBERS[kind] !== 0 || (whole && values.some((v) => !Number.isInteger(v) || v < 0 || v > LARGEST_WHOLE[kind]))) {
      throw new RangeError(kind)
    }
    const offset = Math.ceil(this.length / size) * size
    this.parts.push({ offset, kind, values: [...values] })
    this.length = offset + values.length * size
    return { offset, count: values.length / NUMBERS[kind], kind }
  }

  /** The block, padded with zeros to a multiple of 4 bytes. */
  bytes(): Uint8Array {
    const out = new Uint8Array(Math.ceil(this.length / 4) * 4)
    const view = new DataView(out.buffer)
    for (const { offset, kind, values } of this.parts) {
      const size = NUMBER_BYTES[kind]
      values.forEach((v, i) => {
        const at = offset + i * size
        if (kind.startsWith('f32')) view.setFloat32(at, v, true)
        else if (kind === 'u32') view.setUint32(at, v, true)
        else if (size === 2) view.setUint16(at, v, true)
        else view.setUint8(at, v)
      })
    }
    return out
  }
}

// ── Ids and seeds ──────────────────────────────────────────────────────────────────────────────

const UTF8 = new TextEncoder()

function firstEight(text: string): bigint {
  const hash = blake3(UTF8.encode(text))
  let out = 0n
  for (let i = 7; i >= 0; i--) out = (out << 8n) | BigInt(hash[i]!)
  return out
}

/** A part's 64-bit id: the first 8 bytes of BLAKE3 of its id path, little-endian. */
export function idOf(path: IdPath): bigint {
  return firstEight(path)
}

/**
 * The seed of one purpose of one part: the first 8 bytes of BLAKE3 of
 * `projectId|id path|purpose|n`. `n` is a whole number from 0 to 2^53 − 1, and no part of the key
 * may hold the bar that joins them.
 */
export function seedOf(projectId: string, path: IdPath, purpose: string, n: number): bigint {
  if (!Number.isInteger(n) || n < 0 || n > LARGEST) throw refused('range', [path])
  if ([projectId, path, purpose].some((part) => part.includes('|'))) throw refused('id', [path])
  return firstEight(`${projectId}|${path}|${purpose}|${n}`)
}

/**
 * Orders two texts by the bytes of their UTF-8, as Rust orders strings: UTF-16 code units in
 * order, but a surrogate, half of a character past U+FFFF, after every unit from U+E000 up.
 */
export function compareIds(a: string, b: string): number {
  const n = Math.min(a.length, b.length)
  for (let i = 0; i < n; i++) {
    let x = a.charCodeAt(i)
    let y = b.charCodeAt(i)
    if (x !== y) {
      if (x >= 0xd800 && y >= 0xd800) {
        x = x >= 0xe000 ? x - 0x800 : x + 0x2000
        y = y >= 0xe000 ? y - 0x800 : y + 0x2000
      }
      return x - y
    }
  }
  return a.length - b.length
}

/** Not empty, no empty part between slashes, and no bar. */
const isIdPath = (path: string): boolean => path !== '' && !path.includes('|') && path.split('/').every((part) => part !== '')

const sortedEntries = <T>(record: Readonly<Record<string, T>>): [string, T][] => Object.entries(record).sort(([a], [b]) => compareIds(a, b))

// ── Shape ──────────────────────────────────────────────────────────────────────────────────────

const number = z.number()
const whole = z.number().int().min(0)
const u32 = whole.max(0xffffffff)
const u8 = whole.max(0xff)
const text = z.string()
const sha256 = z.string().regex(/^[0-9a-f]{64}$/)
const vec2 = z.tuple([number, number])
const vec3 = z.tuple([number, number, number])
const mat34 = z.tuple([number, number, number, number, number, number, number, number, number, number, number, number])
/** A field that may be null; read as null when it is missing. */
const orNull = <T extends z.ZodTypeAny>(schema: T) => schema.nullish().transform((v): z.output<T> | null => v ?? null)

const bufferKind = z.enum(['f32', 'f16', 'f32x2', 'f32x3', 'u32', 'u16', 'u8'])
const bufferRef = z.object({ offset: whole, count: whole, kind: bufferKind })
const fileRef = z.object({ sha256, offset: whole, count: whole, kind: bufferKind })
const param = z.union([z.boolean(), number, text, z.array(number)])
const params = z.record(text, param)

const floor = z.object({ id: text, planId: text, level: number, clearHeight: number })
const room = z.object({ id: text, planId: text, use: text, floor: text, outline: z.array(z.array(vec2)), base: number, top: number, circuits: z.array(text) })
const portal = z.object({
  id: text,
  kind: z.enum(['window', 'door', 'opening', 'rooflight', 'void', 'glass-wall']),
  sides: z.tuple([text.nullable(), text.nullable()]),
  outline: z.array(vec3),
  open: number,
  transmission: vec3,
})
const mesh = z.object({
  id: text,
  positions: bufferRef,
  normals: orNull(bufferRef),
  uv: bufferRef,
  indices: bufferRef,
  triangleMaterials: bufferRef,
  closed: z.boolean(),
  edgeRadius: number,
  bevelGroup: orNull(text),
  attributes: z.record(z.enum(['cavity', 'edgeDistance', 'heightAboveGround', 'rainExposure']), bufferRef),
})
const generator = z.object({ id: text, recipe: text, recipeVersion: u32, design: whole, params, materials: z.record(text, u32), faceSize: number })
const instanceOf = z.union([z.object({ mesh: text }), z.object({ generator: text }), z.object({ assembly: text }), z.object({ model: text, sha256 })])
const instance = z.object({
  id: text,
  of: instanceOf,
  transform: mat34,
  copy: orNull(z.object({ names: z.record(text, text), without: z.array(text), params: z.record(text, params) })),
  room: orNull(text),
  source: z.enum(['plan', 'set']),
  circuit: orNull(text),
  visible: z.object({ camera: z.boolean(), light: z.boolean(), reflection: z.boolean() }),
  swap: z.record(text, u32),
  catcher: z.boolean(),
})
const lightBase = { id: text, circuit: text, lumens: number, colour: vec3 }
const light = z.discriminatedUnion('kind', [
  z.object({ ...lightBase, kind: z.literal('sphere'), at: vec3, radius: number }),
  z.object({ ...lightBase, kind: z.literal('spot'), at: vec3, toward: vec3, radius: number, angle: number, soft: number }),
  z.object({ ...lightBase, kind: z.literal('panel'), transform: mat34, width: number, depth: number, spread: number }),
  z.object({ ...lightBase, kind: z.literal('pattern'), at: vec3, transform: mat34, radius: number, candela: bufferRef, vertical: u32, horizontal: u32 }),
])
const assembly = z.object({ id: text, instances: z.array(instance), lights: z.array(light), rooms: z.array(room), portals: z.array(portal) })
const colourInput = z.union([z.object({ rgb: vec3 }), z.object({ texture: u32, tint: vec3 }), z.object({ graph: text, tint: vec3 })])
const valueInput = z.union([z.object({ value: number }), z.object({ texture: u32, low: number, high: number }), z.object({ graph: text, low: number, high: number })])
const material = z.object({
  id: text,
  finish: orNull(text),
  graph: orNull(
    z.object({
      nodes: z.array(z.object({ id: text, kind: text, params: z.record(text, z.union([number, text, vec3])), inputs: z.record(text, text) })),
      outputs: z.record(text, text),
    })
  ),
  seed: whole,
  scale: number,
  layers: z.array(
    z.object({ kind: z.enum(['wear', 'dirt', 'wet']), amount: number, mask: valueInput, base: orNull(colourInput), roughness: orNull(valueInput) })
  ),
  base: colourInput,
  roughness: valueInput,
  metal: number,
  anisotropy: number,
  grain: number,
  ior: number,
  coat: number,
  coatRoughness: number,
  coatDarkening: number,
  fuzz: number,
  fuzzColour: vec3,
  fuzzRoughness: number,
  thinFilm: orNull(z.object({ thickness: number, ior: number })),
  transmission: number,
  thin: z.boolean(),
  panes: u8,
  visibleTransmittance: orNull(number),
  visibleReflectance: orNull(number),
  coated: z.boolean(),
  translucent: number,
  absorption: vec3,
  opacity: valueInput,
  normalMap: orNull(u32),
  relief: orNull(z.object({ height: valueInput, depth: number })),
  glow: orNull(z.object({ colour: colourInput, cd: number })),
  layout: z.object({ kind: z.enum(['box', 'uv', 'set-out']), turn: number, vary: number }),
})
const texture = z.object({
  name: text,
  sha256,
  data: z.union([z.object({ pixels: bufferRef }), z.object({ file: text })]),
  width: u32,
  height: u32,
  channels: u8,
  space: z.enum(['srgb', 'linear']),
  metres: vec2,
})
const sky = z.object({
  kind: z.enum(['computed', 'picture', 'plain']),
  model: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('multiple-scattering') }),
    z.object({ kind: z.literal('hosek-wilkie') }),
    z.object({ kind: z.literal('cie'), type: u8 }),
    z.object({ kind: z.literal('perez'), epsilon: number, delta: number }),
  ]),
  sunToward: vec3,
  sunLux: number,
  sunColour: vec3,
  sunSize: number,
  skyLux: number,
  haze: number,
  picture: orNull(u32),
  ground: vec3,
  stars: z.boolean(),
  cloudCover: number,
  moon: orNull(z.object({ toward: vec3, lux: number, phase: number })),
})
const box = z.tuple([vec3, vec3])
const volume = z.object({
  id: text,
  shape: z.union([z.object({ box }), z.object({ mesh: text }), z.object({ height: number, falloff: number })]),
  density: number,
  albedo: vec3,
  forward: number,
  grid: orNull(z.object({ cells: vec3, box, density: fileRef, temperature: orNull(fileRef) })),
})
const camera = z.object({
  id: text,
  kind: z.enum(['perspective', 'parallel', 'around']),
  position: vec3,
  direction: vec3,
  up: vec3,
  focalLength: number,
  shift: vec2,
  projection: z.discriminatedUnion('kind', [z.object({ kind: z.literal('perspective') }), z.object({ kind: z.literal('pannini'), d: number })]),
  verticals: number,
  span: number,
  focus: number,
  aperture: number,
  near: number,
  width: u32,
  height: u32,
  exposure: orNull(number),
  showing: orNull(text),
  cutFloor: orNull(text),
})
const sceneSchema = z.object({
  contract: z.literal(SCENE_CONTRACT),
  version: z.literal(SCENE_VERSION),
  madeFrom: z.object({ plan: sha256, style: orNull(sha256), library: sha256, models: sha256 }),
  projectId: text,
  seed: whole,
  origin: vec3,
  floors: z.array(floor),
  rooms: z.array(room),
  portals: z.array(portal),
  meshes: z.array(mesh),
  generators: z.array(generator),
  assemblies: z.array(assembly),
  instances: z.array(instance),
  materials: z.array(material),
  textures: z.array(texture),
  lights: z.array(light),
  circuits: z.array(z.object({ id: text, name: text, room: orNull(text), group: text, level: number })),
  splats: z.array(z.object({ id: text, sha256, transform: mat34, clear: z.array(text) })),
  sky,
  volumes: z.array(volume),
  cameras: z.array(camera),
  showings: z.array(z.object({ id: text, hide: z.array(text), only: orNull(z.array(text)) })),
})

const point = z.tuple([z.number().int(), z.number().int(), z.number().int()])
const lineSceneSchema = z.object({
  contract: z.literal(LINE_SCENE_CONTRACT),
  version: z.literal(LINE_SCENE_VERSION),
  origin: vec3,
  faces: z.array(z.object({ part: text, kind: text, material: orNull(text), phase: z.enum(['existing', 'demolished', 'new']), rings: z.array(z.array(point)) })),
  curves: z.array(
    z.object({
      part: text,
      kind: z.enum(['cylinder', 'sphere', 'vault']),
      centre: point,
      axis: vec3,
      radius: z.number().int(),
      from: number,
      to: number,
      height: z.number().int(),
    })
  ),
})

// ── Reading as far as the type ─────────────────────────────────────────────────────────────────

interface Document {
  readonly contract: string
  readonly version: number
  /** Where the document keeps a number at 64 bits rather than 32. */
  readonly wide: (path: readonly string[]) => boolean
}

const SCENE: Document = {
  contract: SCENE_CONTRACT,
  version: SCENE_VERSION,
  // The origin, and recipes' and patterns' settings.
  wide: (p) =>
    (p[0] === 'origin' && p.length === 2) ||
    (p[0] === 'generators' && p[2] === 'params') ||
    (p[0] === 'instances' && p[2] === 'copy' && p[3] === 'params') ||
    (p[0] === 'assemblies' && p[2] === 'instances' && p[4] === 'copy' && p[5] === 'params') ||
    (p[0] === 'materials' && p[2] === 'graph' && p[3] === 'nodes' && p[5] === 'params' && p.length === 7),
}

const LINE: Document = {
  contract: LINE_SCENE_CONTRACT,
  version: LINE_SCENE_VERSION,
  // The origin, and curves' axes and angles.
  wide: (p) => (p[0] === 'origin' && p.length === 2) || (p[0] === 'curves' && p[2] === 'axis' && p.length === 4) || (p[0] === 'curves' && (p[2] === 'from' || p[2] === 'to') && p.length === 3),
}

/** The lists whose items are records, and the field that names each item. */
const RECORDS: Readonly<Record<string, string>> = {
  assemblies: 'id',
  cameras: 'id',
  circuits: 'id',
  curves: 'part',
  faces: 'part',
  floors: 'id',
  generators: 'id',
  instances: 'id',
  lights: 'id',
  materials: 'id',
  meshes: 'id',
  portals: 'id',
  rooms: 'id',
  showings: 'id',
  splats: 'id',
  textures: 'name',
  volumes: 'id',
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** The id of the innermost record on the way to a place, if there is one. */
function idsAt(root: unknown, path: readonly string[]): string[] {
  let found: string | undefined
  let here: unknown = root
  for (let i = 0; i < path.length; i++) {
    const part = path[i]!
    let next: unknown = undefined
    if (Array.isArray(here)) next = /^\d+$/.test(part) ? here[Number(part)] : undefined
    else if (isObject(here)) next = Object.prototype.hasOwnProperty.call(here, part) ? here[part] : undefined
    if (next === undefined) break
    const key = i > 0 && Array.isArray(here) ? RECORDS[path[i - 1]!] : undefined
    if (key !== undefined && isObject(next) && typeof next[key] === 'string') found = next[key]
    here = next
  }
  return found === undefined ? [] : [found]
}

function wrongVersion(form: Document, found: number): SceneError {
  return new SceneError(WRONG_VERSION, [], { contract: form.contract, found, known: form.version })
}

/** The contract and the version, read before anything else, so a later version is named as one. */
function head(value: unknown, form: Document): void {
  if (!isObject(value)) throw fail('shape', '', [])
  if (value['contract'] !== form.contract) throw fail('contract', '/contract', [])
  const version = value['version']
  if (typeof version === 'number' && Number.isInteger(version) && version !== form.version) throw wrongVersion(form, version)
}

/** A surrogate without its other half, which UTF-8 cannot hold. */
const LONE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/

/**
 * What JSON cannot carry: a field left undefined, which JSON would leave out; NaN and infinity,
 * which it would write as null; a number past a 32-bit float where the contract keeps 32 bits;
 * and text UTF-8 cannot hold. Keys are walked in byte order, as the crate walks them.
 */
function walk(value: unknown, path: string[], form: Document, root: unknown): void {
  const at = (): string => pointer(path)
  if (value === undefined || typeof value === 'bigint' || typeof value === 'function' || typeof value === 'symbol') throw fail('shape', at(), idsAt(root, path))
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || (!form.wide(path) && !Number.isFinite(Math.fround(value)))) throw fail('finite', at(), idsAt(root, path))
  } else if (typeof value === 'string') {
    if (LONE.test(value)) throw fail('shape', at(), idsAt(root, path))
  } else if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      path.push(String(i))
      walk(value[i], path, form, root)
      path.pop()
    }
  } else if (isObject(value)) {
    for (const key of Object.keys(value).sort(compareIds)) {
      path.push(key)
      if (LONE.test(key)) throw fail('shape', at(), idsAt(root, path))
      walk(value[key], path, form, root)
      path.pop()
    }
  }
}

/** The document as its type, or the first fault of shape. */
function shaped<T>(value: unknown, schema: z.ZodType<T, z.ZodTypeDef, unknown>): T {
  const parsed = schema.safeParse(value)
  if (parsed.success) return parsed.data
  const path = (parsed.error.issues[0]?.path ?? []).map(String)
  throw fail('shape', pointer(path), idsAt(value, path))
}

// ── The rules ──────────────────────────────────────────────────────────────────────────────────

/** A list at the top of the scene and the same list in each assembly, with where each is. */
function lists<T>(scene: Scene, name: string, top: readonly T[], inner: (a: Assembly) => readonly T[]): (readonly [string, readonly T[]])[] {
  return [[`/${name}`, top] as const, ...scene.assemblies.map((a, i) => [`/assemblies/${i}/${name}`, inner(a)] as const)]
}

function pathOk(path: string, at: string): void {
  if (!isIdPath(path)) throw fail('id', at, [path])
}

/** The first place a list of ids is not in increasing byte order (strictly, unless repeats are allowed), and the id there. */
function outOfOrder(ids: readonly string[], strict: boolean): number | undefined {
  for (let i = 1; i < ids.length; i++) {
    const c = compareIds(ids[i]!, ids[i - 1]!)
    if (c < 0 || (strict && c === 0)) return i
  }
  return undefined
}

function inOrder(ids: readonly string[], at: string, owner?: string): void {
  const i = outOfOrder(ids, true)
  if (i !== undefined) throw fail('order', `${at}/${i}`, [owner ?? ids[i]!])
}

/** The determinant of a transform's turning part, its numbers taken at 32 bits as the engine holds them. */
function determinant(t: Mat34): number {
  const a = (k: number): number => Math.fround(t[k]!)
  return a(0) * (a(5) * a(10) - a(6) * a(9)) - a(1) * (a(4) * a(10) - a(6) * a(8)) + a(2) * (a(4) * a(9) - a(5) * a(8))
}

const DEEPEST = 3

function rules(s: Scene, block: Uint8Array, idOfPath: (path: string) => bigint): void {
  const rooms = lists(s, 'rooms', s.rooms, (a) => a.rooms)
  const portals = lists(s, 'portals', s.portals, (a) => a.portals)
  const instances = lists(s, 'instances', s.instances, (a) => a.instances)
  const lights = lists(s, 'lights', s.lights, (a) => a.lights)

  // Ranges.
  if (s.seed > LARGEST) throw fail('range', '/seed', [])
  s.generators.forEach((g, i) => {
    if (g.design > LARGEST) throw fail('range', `/generators/${i}/design`, [g.id])
  })
  s.materials.forEach((m, i) => {
    if (m.seed > LARGEST) throw fail('range', `/materials/${i}/seed`, [m.id])
    if (m.panes < 1 || m.panes > 3) throw fail('range', `/materials/${i}/panes`, [m.id])
  })
  s.textures.forEach((t, i) => {
    if (![1, 3, 4].includes(t.channels)) throw fail('range', `/textures/${i}/channels`, [t.name])
    if (t.width === 0) throw fail('range', `/textures/${i}/width`, [t.name])
    if (t.height === 0) throw fail('range', `/textures/${i}/height`, [t.name])
  })
  for (const [at, list] of lights) {
    list.forEach((l, i) => {
      if (l.kind !== 'pattern') return
      if (l.vertical === 0) throw fail('range', `${at}/${i}/vertical`, [l.id])
      if (l.horizontal === 0) throw fail('range', `${at}/${i}/horizontal`, [l.id])
    })
  }
  if (s.sky.model.kind === 'cie' && (s.sky.model.type < 1 || s.sky.model.type > 15)) throw fail('range', '/sky/model/type', [])

  // Id paths.
  s.floors.forEach((f, i) => pathOk(f.id, `/floors/${i}/id`))
  for (const [at, list] of rooms) {
    list.forEach((r, i) => {
      pathOk(r.id, `${at}/${i}/id`)
      pathOk(r.floor, `${at}/${i}/floor`)
      r.circuits.forEach((c, j) => pathOk(c, `${at}/${i}/circuits/${j}`))
    })
  }
  for (const [at, list] of portals) {
    list.forEach((p, i) => {
      pathOk(p.id, `${at}/${i}/id`)
      p.sides.forEach((side, k) => {
        if (side !== null) pathOk(side, `${at}/${i}/sides/${k}`)
      })
    })
  }
  s.meshes.forEach((m, i) => pathOk(m.id, `/meshes/${i}/id`))
  s.generators.forEach((g, i) => pathOk(g.id, `/generators/${i}/id`))
  s.assemblies.forEach((a, i) => pathOk(a.id, `/assemblies/${i}/id`))
  for (const [at, list] of instances) {
    list.forEach((t, i) => {
      const here = `${at}/${i}`
      pathOk(t.id, `${here}/id`)
      if ('mesh' in t.of) pathOk(t.of.mesh, `${here}/of/mesh`)
      else if ('generator' in t.of) pathOk(t.of.generator, `${here}/of/generator`)
      else if ('assembly' in t.of) pathOk(t.of.assembly, `${here}/of/assembly`)
      if (t.room !== null) pathOk(t.room, `${here}/room`)
      if (t.circuit !== null) pathOk(t.circuit, `${here}/circuit`)
      if (t.copy !== null) {
        for (const [local, own] of sortedEntries(t.copy.names)) {
          pathOk(local, `${here}/copy/names/${escape(local)}`)
          pathOk(own, `${here}/copy/names/${escape(local)}`)
        }
        t.copy.without.forEach((local, j) => pathOk(local, `${here}/copy/without/${j}`))
        for (const [local] of sortedEntries(t.copy.params)) pathOk(local, `${here}/copy/params/${escape(local)}`)
      }
    })
  }
  s.materials.forEach((m, i) => pathOk(m.id, `/materials/${i}/id`))
  for (const [at, list] of lights) {
    list.forEach((l, i) => {
      pathOk(l.id, `${at}/${i}/id`)
      pathOk(l.circuit, `${at}/${i}/circuit`)
    })
  }
  s.circuits.forEach((c, i) => {
    pathOk(c.id, `/circuits/${i}/id`)
    if (c.room !== null) pathOk(c.room, `/circuits/${i}/room`)
  })
  s.splats.forEach((p, i) => {
    pathOk(p.id, `/splats/${i}/id`)
    p.clear.forEach((m, j) => pathOk(m, `/splats/${i}/clear/${j}`))
  })
  s.volumes.forEach((v, i) => {
    pathOk(v.id, `/volumes/${i}/id`)
    if ('mesh' in v.shape) pathOk(v.shape.mesh, `/volumes/${i}/shape/mesh`)
  })
  s.cameras.forEach((c, i) => {
    pathOk(c.id, `/cameras/${i}/id`)
    if (c.showing !== null) pathOk(c.showing, `/cameras/${i}/showing`)
    if (c.cutFloor !== null) pathOk(c.cutFloor, `/cameras/${i}/cutFloor`)
  })
  s.showings.forEach((w, i) => {
    pathOk(w.id, `/showings/${i}/id`)
    w.hide.forEach((p, j) => pathOk(p, `/showings/${i}/hide/${j}`))
    if (w.only !== null) w.only.forEach((p, j) => pathOk(p, `/showings/${i}/only/${j}`))
  })

  // Order.
  inOrder(s.floors.map((f) => f.id), '/floors')
  for (const [at, list] of rooms) {
    inOrder(list.map((r) => r.id), at)
    list.forEach((r, i) => inOrder(r.circuits, `${at}/${i}/circuits`, r.id))
  }
  for (const [at, list] of portals) inOrder(list.map((p) => p.id), at)
  inOrder(s.meshes.map((m) => m.id), '/meshes')
  inOrder(s.generators.map((g) => g.id), '/generators')
  inOrder(s.assemblies.map((a) => a.id), '/assemblies')
  for (const [at, list] of instances) {
    inOrder(list.map((t) => t.id), at)
    list.forEach((t, i) => {
      if (t.copy !== null) inOrder(t.copy.without, `${at}/${i}/copy/without`, t.id)
    })
  }
  inOrder(s.materials.map((m) => m.id), '/materials')
  s.materials.forEach((m, i) => {
    if (m.graph !== null) inOrder(m.graph.nodes.map((n) => n.id), `/materials/${i}/graph/nodes`, m.id)
  })
  inOrder(s.textures.map((t) => t.name), '/textures')
  for (const [at, list] of lights) inOrder(list.map((l) => l.id), at)
  inOrder(s.circuits.map((c) => c.id), '/circuits')
  inOrder(s.splats.map((p) => p.id), '/splats')
  s.splats.forEach((p, i) => inOrder(p.clear, `/splats/${i}/clear`, p.id))
  inOrder(s.volumes.map((v) => v.id), '/volumes')
  inOrder(s.cameras.map((c) => c.id), '/cameras')
  inOrder(s.showings.map((w) => w.id), '/showings')
  s.showings.forEach((w, i) => {
    inOrder(w.hide, `/showings/${i}/hide`, w.id)
    if (w.only !== null) inOrder(w.only, `/showings/${i}/only`, w.id)
  })

  // Assemblies' names, and copies only on placings of assemblies.
  s.assemblies.forEach((a, i) => {
    if (!a.id.startsWith('@')) throw fail('assembly', `/assemblies/${i}/id`, [a.id])
    const within = (id: string, list: string, j: number): void => {
      if (!id.startsWith(`${a.id}/`)) throw fail('assembly', `/assemblies/${i}/${list}/${j}/id`, [id])
    }
    a.instances.forEach((t, j) => within(t.id, 'instances', j))
    a.lights.forEach((l, j) => within(l.id, 'lights', j))
    a.rooms.forEach((r, j) => within(r.id, 'rooms', j))
    a.portals.forEach((p, j) => within(p.id, 'portals', j))
  })
  for (const [at, list] of instances) {
    list.forEach((t, i) => {
      if (t.copy !== null && !('assembly' in t.of)) throw fail('assembly', `${at}/${i}/copy`, [t.id])
    })
  }

  // Ids that clash.
  const paths = [
    ...s.floors.map((f) => f.id),
    ...rooms.flatMap(([, list]) => list.map((r) => r.id)),
    ...portals.flatMap(([, list]) => list.map((p) => p.id)),
    ...s.meshes.map((m) => m.id),
    ...s.generators.map((g) => g.id),
    ...s.assemblies.map((a) => a.id),
    ...instances.flatMap(([, list]) => list.map((t) => t.id)),
    ...lights.flatMap(([, list]) => list.map((l) => l.id)),
    ...s.splats.map((p) => p.id),
    ...s.volumes.map((v) => v.id),
  ]
  const seen = new Map<bigint, string>()
  for (const path of paths) {
    const id = idOfPath(path)
    const other = seen.get(id)
    if (other === undefined) seen.set(id, path)
    else if (other !== path) throw new SceneError(BAD_SCENE, [other, path].sort(compareIds), { rule: 'id-clash', id: id.toString(16).padStart(16, '0') })
  }

  // Buffers, and the numbers in them.
  const view = new DataView(block.buffer, block.byteOffset, block.byteLength)
  const numberAt = (b: BufferRef, n: number): number => {
    const at = b.offset + n * NUMBER_BYTES[b.kind]
    if (b.kind.startsWith('f32')) return view.getFloat32(at, true)
    if (b.kind === 'u32') return view.getUint32(at, true)
    if (NUMBER_BYTES[b.kind] === 2) return view.getUint16(at, true)
    return view.getUint8(at)
  }
  const buffer = (b: BufferRef, kinds: readonly BufferKind[], at: string, id: string): void => {
    if (!kinds.includes(b.kind) || b.offset % NUMBER_BYTES[b.kind] !== 0 || b.offset + b.count * NUMBER_BYTES[b.kind] * NUMBERS[b.kind] > block.length) {
      throw fail('buffer', at, [id])
    }
  }
  const count = (b: BufferRef, n: number, at: string, id: string): void => {
    if (b.count !== n) throw fail('buffer', at, [id])
  }
  // A 16-bit float with every bit of its exponent set is not finite.
  const finite = (b: BufferRef, at: string, id: string): void => {
    if (!b.kind.startsWith('f')) return
    const per = NUMBERS[b.kind]
    for (let n = 0; n < b.count * per; n++) {
      const ok = b.kind === 'f16' ? ((numberAt(b, n) >> 10) & 0x1f) !== 0x1f : Number.isFinite(numberAt(b, n))
      if (!ok) throw fail('finite', at, [id], { element: Math.floor(n / per) })
    }
  }
  s.meshes.forEach((m, i) => {
    const at = (field: string): string => `/meshes/${i}/${field}`
    const corners = m.positions.count
    const attributes = sortedEntries(m.attributes as Readonly<Record<string, BufferRef>>)
    buffer(m.positions, ['f32x3'], at('positions'), m.id)
    if (m.normals !== null) {
      buffer(m.normals, ['f32x3'], at('normals'), m.id)
      count(m.normals, corners, at('normals'), m.id)
    }
    buffer(m.uv, ['f32x2'], at('uv'), m.id)
    count(m.uv, corners, at('uv'), m.id)
    buffer(m.indices, ['u32', 'u16'], at('indices'), m.id)
    if (m.indices.count === 0 || m.indices.count % 3 !== 0) throw fail('buffer', at('indices'), [m.id])
    buffer(m.triangleMaterials, ['u32', 'u16', 'u8'], at('triangleMaterials'), m.id)
    count(m.triangleMaterials, m.indices.count / 3, at('triangleMaterials'), m.id)
    for (const [name, b] of attributes) {
      buffer(b, ['f32'], at(`attributes/${name}`), m.id)
      count(b, corners, at(`attributes/${name}`), m.id)
    }
    finite(m.positions, at('positions'), m.id)
    if (m.normals !== null) finite(m.normals, at('normals'), m.id)
    finite(m.uv, at('uv'), m.id)
    for (const [name, b] of attributes) finite(b, at(`attributes/${name}`), m.id)
    for (let k = 0; k < m.indices.count; k++) {
      if (numberAt(m.indices, k) >= corners) throw fail('index', at('indices'), [m.id], { element: k })
    }
    for (let t = 0; t < m.triangleMaterials.count; t++) {
      if (numberAt(m.triangleMaterials, t) >= s.materials.length) throw fail('index', at('triangleMaterials'), [m.id], { element: t })
    }
    const corner = (c: number): Vec3 => [numberAt(m.positions, 3 * c), numberAt(m.positions, 3 * c + 1), numberAt(m.positions, 3 * c + 2)]
    for (let t = 0; t < m.indices.count / 3; t++) {
      const [p0, p1, p2] = [0, 1, 2].map((k) => corner(numberAt(m.indices, 3 * t + k))) as [Vec3, Vec3, Vec3]
      const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]] as const
      const e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]] as const
      const cross = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
      if (cross.every((c) => c === 0)) throw fail('zero-area', at('indices'), [m.id], { triangle: t })
    }
  })
  s.textures.forEach((t, i) => {
    if (!('pixels' in t.data)) return
    const at = `/textures/${i}/data/pixels`
    buffer(t.data.pixels, ['u8', 'u16', 'f16', 'f32'], at, t.name)
    count(t.data.pixels, t.width * t.height * t.channels, at, t.name)
    finite(t.data.pixels, at, t.name)
  })
  for (const [list, ls] of lights) {
    ls.forEach((l, i) => {
      if (l.kind !== 'pattern') return
      const at = `${list}/${i}/candela`
      buffer(l.candela, ['f32'], at, l.id)
      count(l.candela, l.vertical * l.horizontal, at, l.id)
      finite(l.candela, at, l.id)
    })
  }

  // Materials' textures and graph outputs, recipes' and copies' materials, the sky's picture.
  s.materials.forEach((m, i) => {
    const textureAt = (n: number, at: string): void => {
      if (n >= s.textures.length) throw fail('index', `${at}/texture`, [m.id])
    }
    const graphAt = (output: string, at: string): void => {
      if (m.graph === null || !Object.prototype.hasOwnProperty.call(m.graph.outputs, output)) throw fail('reference', at, [m.id])
    }
    const colour = (input: ColourInput, at: string): void => {
      if ('texture' in input) textureAt(input.texture, at)
      else if ('graph' in input) graphAt(input.graph, at)
    }
    const value = (input: ValueInput, at: string): void => {
      if ('texture' in input) textureAt(input.texture, at)
      else if ('graph' in input) graphAt(input.graph, at)
    }
    const at = (field: string): string => `/materials/${i}/${field}`
    colour(m.base, at('base'))
    value(m.roughness, at('roughness'))
    m.layers.forEach((layer, k) => {
      value(layer.mask, at(`layers/${k}/mask`))
      if (layer.base !== null) colour(layer.base, at(`layers/${k}/base`))
      if (layer.roughness !== null) value(layer.roughness, at(`layers/${k}/roughness`))
    })
    value(m.opacity, at('opacity'))
    if (m.normalMap !== null && m.normalMap >= s.textures.length) throw fail('index', at('normalMap'), [m.id])
    if (m.relief !== null) value(m.relief.height, at('relief/height'))
    if (m.glow !== null) colour(m.glow.colour, at('glow/colour'))
  })
  s.generators.forEach((g, i) => {
    for (const [slot, n] of sortedEntries(g.materials)) {
      if (n >= s.materials.length) throw fail('index', `/generators/${i}/materials/${escape(slot)}`, [g.id])
    }
  })
  for (const [at, list] of instances) {
    list.forEach((t, i) => {
      for (const [slot, n] of sortedEntries(t.swap)) {
        if (n >= s.materials.length) throw fail('index', `${at}/${i}/swap/${escape(slot)}`, [t.id])
      }
    })
  }
  if (s.sky.picture !== null && s.sky.picture >= s.textures.length) throw fail('index', '/sky/picture', [])

  // Names that point at nothing.
  const meshes = new Set(s.meshes.map((m) => m.id))
  const generators = new Set(s.generators.map((g) => g.id))
  const assemblies = new Set(s.assemblies.map((a) => a.id))
  for (const [at, list] of instances) {
    list.forEach((t, i) => {
      const found = 'mesh' in t.of ? meshes.has(t.of.mesh) : 'generator' in t.of ? generators.has(t.of.generator) : 'assembly' in t.of ? assemblies.has(t.of.assembly) : true
      if (!found) throw fail('reference', `${at}/${i}/of`, [t.id])
    })
  }
  s.volumes.forEach((v, i) => {
    if ('mesh' in v.shape && !meshes.has(v.shape.mesh)) throw fail('reference', `/volumes/${i}/shape/mesh`, [v.id])
  })
  s.splats.forEach((p, i) => {
    p.clear.forEach((m, j) => {
      if (!meshes.has(m)) throw fail('reference', `/splats/${i}/clear/${j}`, [p.id])
    })
  })

  // Transforms with no volume; a mirrored one is allowed.
  const transform = (t: Mat34, at: string, id: string): void => {
    if (determinant(t) === 0) throw fail('zero-scale', at, [id])
  }
  for (const [at, list] of instances) list.forEach((t, i) => transform(t.transform, `${at}/${i}/transform`, t.id))
  s.splats.forEach((p, i) => transform(p.transform, `/splats/${i}/transform`, p.id))
  for (const [at, list] of lights) {
    list.forEach((l, i) => {
      if (l.kind === 'panel' || l.kind === 'pattern') transform(l.transform, `${at}/${i}/transform`, l.id)
    })
  }

  // No assembly places itself, and none is placed more than three deep.
  const index = new Map(s.assemblies.map((a, i) => [a.id, i] as const))
  const state: (number | 'open' | undefined)[] = []
  const depth = (i: number, level: number): number => {
    if (level > DEEPEST) return Infinity
    const known = state[i]
    if (known === 'open') return Infinity
    if (known !== undefined) return known
    state[i] = 'open'
    let deepest = 1
    for (const t of s.assemblies[i]!.instances) {
      const j = 'assembly' in t.of ? index.get(t.of.assembly) : undefined
      if (j === undefined) continue
      const inner = depth(j, level + 1)
      if (inner === Infinity) return Infinity
      deepest = Math.max(deepest, inner + 1)
    }
    state[i] = deepest
    return deepest
  }
  s.assemblies.forEach((a, i) => {
    if (depth(i, 0) > DEEPEST) throw fail('assembly', `/assemblies/${i}`, [a.id])
  })
}

function checked(value: unknown, block: Uint8Array, idOfPath: (path: string) => bigint): Scene {
  head(value, SCENE)
  walk(value, [], SCENE, value)
  const scene: Scene = shaped(value, sceneSchema)
  rules(scene, block, idOfPath)
  return scene
}

/**
 * Holds a scene and its block to every rule of the contract, and gives it back as the engine
 * reads it. Throws a `SceneError`.
 */
export function checkScene(scene: Scene, block: Uint8Array, options: { readonly idOf?: (path: IdPath) => bigint } = {}): Scene {
  return checked(scene, block, options.idOf ?? idOf)
}

/** JSON with every object's keys in the byte order of their UTF-8: the same text every time. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (isObject(value)) {
    const keys = Object.keys(value).sort(compareIds)
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

const MAGIC = UTF8.encode(SCENE_MAGIC)
const HEAD = 16

/** A scene file of JSON text and a block, the JSON padded with spaces. It does not read the JSON: `writeScene` writes a scene the rules allow. */
export function frameScene(json: string, block: Uint8Array): Uint8Array {
  const text = UTF8.encode(json)
  const padded = Math.ceil(text.length / 16) * 16
  const out = new Uint8Array(HEAD + padded + block.length)
  const view = new DataView(out.buffer)
  out.set(MAGIC, 0)
  view.setUint32(8, padded, true)
  view.setUint32(12, 0, true)
  out.set(text, HEAD)
  out.fill(0x20, HEAD + text.length, HEAD + padded)
  out.set(block, HEAD + padded)
  return out
}

/** Writes a scene file, after holding the scene to every rule of the contract. */
export function writeScene(scene: Scene, block: Uint8Array): Uint8Array {
  return frameScene(canonical(checkScene(scene, block)), block)
}

/** Reads a scene file and holds it to every rule of the contract. */
export function readScene(bytes: Uint8Array): { readonly scene: Scene; readonly block: Uint8Array } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (bytes.length < HEAD || MAGIC.some((b, i) => bytes[i] !== b) || view.getUint32(12, true) !== 0) throw refused('container')
  const length = view.getUint32(8, true)
  if (length % 16 !== 0 || length > bytes.length - HEAD) throw refused('container')
  let value: unknown
  try {
    value = JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes.subarray(HEAD, HEAD + length)))
  } catch {
    throw refused('json')
  }
  const block = bytes.subarray(HEAD + length)
  return { scene: checked(value, block, idOf), block }
}

// ── The line scene's rules ─────────────────────────────────────────────────────────────────────

/** Whether a ring spans no area: fewer than three points, or a Newell normal of exactly zero in whole micrometres. */
function ringIsFlat(ring: readonly Vec3[]): boolean {
  if (ring.length < 3) return true
  let [nx, ny, nz] = [0n, 0n, 0n]
  ring.forEach((a, k) => {
    const b = ring[(k + 1) % ring.length]!
    const [ax, ay, az] = a.map(BigInt) as [bigint, bigint, bigint]
    const [bx, by, bz] = b.map(BigInt) as [bigint, bigint, bigint]
    nx += (ay - by) * (az + bz)
    ny += (az - bz) * (ax + bx)
    nz += (ax - bx) * (ay + by)
  })
  return nx === 0n && ny === 0n && nz === 0n
}

/** Holds a line scene to every rule of the contract, and gives it back as the line crate reads it. */
export function checkLineScene(scene: LineScene): LineScene {
  head(scene, LINE)
  walk(scene, [], LINE, scene)
  const s: LineScene = shaped(scene, lineSceneSchema)
  const far = (v: number): boolean => Math.abs(v) > LARGEST
  s.faces.forEach((f, i) =>
    f.rings.forEach((ring, r) =>
      ring.forEach((p, k) =>
        p.forEach((v, c) => {
          if (far(v)) throw fail('range', `/faces/${i}/rings/${r}/${k}/${c}`, [f.part])
        })
      )
    )
  )
  s.curves.forEach((c, i) => {
    c.centre.forEach((v, k) => {
      if (far(v)) throw fail('range', `/curves/${i}/centre/${k}`, [c.part])
    })
    if (c.radius <= 0 || far(c.radius)) throw fail('range', `/curves/${i}/radius`, [c.part])
    if (c.height < 0 || far(c.height)) throw fail('range', `/curves/${i}/height`, [c.part])
  })
  s.faces.forEach((f, i) => pathOk(f.part, `/faces/${i}/part`))
  s.curves.forEach((c, i) => pathOk(c.part, `/curves/${i}/part`))
  for (const [name, list] of [['faces', s.faces.map((f) => f.part)], ['curves', s.curves.map((c) => c.part)]] as const) {
    const i = outOfOrder(list, false)
    if (i !== undefined) throw fail('order', `/${name}/${i}`, [list[i]!])
  }
  s.faces.forEach((f, i) => {
    if (f.rings.length === 0) throw fail('zero-area', `/faces/${i}/rings`, [f.part])
    f.rings.forEach((ring, r) => {
      if (ringIsFlat(ring)) throw fail('zero-area', `/faces/${i}/rings/${r}`, [f.part])
    })
  })
  return s
}

/** Writes a line scene's JSON, after holding it to every rule of the contract. */
export function writeLineScene(scene: LineScene): string {
  return canonical(checkLineScene(scene))
}

/** Reads a line scene's JSON and holds it to every rule of the contract. */
export function readLineScene(json: string): LineScene {
  let value: unknown
  try {
    value = JSON.parse(json)
  } catch {
    throw refused('json')
  }
  return checkLineScene(value as LineScene)
}

// ── The files beside the scene ─────────────────────────────────────────────────────────────────

/** A file the scene names by SHA-256 and does not carry, the part that needs it, and its name in the project (its SHA-256 when it has none). */
export interface NamedFile {
  readonly sha256: string
  readonly id: IdPath
  readonly name: string
}

/**
 * Every file the scene names, once each, in the order of their SHA-256: models, pictures, scans
 * and simulated grids. For two parts that need one file, the first: placings, then assemblies'
 * placings, textures, scans and volumes.
 */
export function namedFiles(scene: Scene): NamedFile[] {
  const out: NamedFile[] = []
  for (const t of [...scene.instances, ...scene.assemblies.flatMap((a) => a.instances)]) {
    if ('model' in t.of) out.push({ sha256: t.of.sha256, id: t.id, name: t.of.model })
  }
  for (const t of scene.textures) if ('file' in t.data) out.push({ sha256: t.sha256, id: t.name, name: t.data.file })
  for (const p of scene.splats) out.push({ sha256: p.sha256, id: p.id, name: p.sha256 })
  for (const v of scene.volumes) {
    if (v.grid === null) continue
    out.push({ sha256: v.grid.density.sha256, id: v.id, name: v.grid.density.sha256 })
    if (v.grid.temperature !== null) out.push({ sha256: v.grid.temperature.sha256, id: v.id, name: v.grid.temperature.sha256 })
  }
  out.sort((a, b) => compareIds(a.sha256, b.sha256))
  return out.filter((f, i) => i === 0 || out[i - 1]!.sha256 !== f.sha256)
}
