/**
 * The set recipe language's types (SHP-7a): a recipe as JSON, and the plain steps a recipe is
 * worked out to for the shape kit.
 *
 * Lengths are metres and angles degrees, as in anything a person or agent types. A number may be
 * written as an expression (`expression.ts`); a shape is placed one way, by an anchor of a shape
 * already made; a step never holds other steps.
 */

export type Vec2 = readonly [number, number]
export type Vec3 = readonly [number, number, number]

/**
 * A number, or an expression that works one out: + − * / ( ), floor, ceil, round, clamp, min,
 * max, sin, cos, the inputs, the draws, `let`s and the facts (`size.width`, `host.height`,
 * `sun.altitude` …).
 */
export type Num = number | string
export type Loose<T> = T extends number
  ? Num
  : T extends readonly unknown[]
    ? { readonly [K in keyof T]: Loose<T[K]> }
    : T extends object
      ? { readonly [K in keyof T]: Loose<T[K]> }
      : T

export type Unit = 'm' | 'deg' | 'count' | 'share'

/** `named` is a profile from the library, or `circle` or `rectangle`; `size` is its width and height. */
export type Profile = { readonly ring: readonly Vec2[] } | { readonly named: string; readonly size: Vec2 }
export type PathRef =
  | { readonly points: readonly Vec3[]; readonly closed: boolean }
  | { readonly along: 'room-floor' | 'room-ceiling' | 'wall-top' | 'eaves' | 'stair-edge' | 'opening-edge'; readonly of: string }

/** The shape steps. Every shape stands with the middle of its base at `at`. */
export type ShapeStep =
  | { readonly op: 'box'; readonly name: string; readonly size: Vec3; readonly at: Vec3 }
  | { readonly op: 'place'; readonly name: string; readonly of: string; readonly at: Vec3; readonly turn: Vec3; readonly scale: Vec3 }
  | { readonly op: 'push'; readonly name: string; readonly profile: Profile; readonly height: number; readonly taper: number }
  | { readonly op: 'sweep'; readonly name: string; readonly profile: Profile; readonly path: PathRef; readonly corners: 'mitre' | 'round' | 'square' }
  | { readonly op: 'turn'; readonly name: string; readonly profile: Profile; readonly degrees: number; readonly rise: number }
  | { readonly op: 'loft'; readonly name: string; readonly profiles: readonly Profile[]; readonly heights: readonly number[] }
  | { readonly op: 'join' | 'cut' | 'overlap'; readonly name: string; readonly of: string; readonly with: readonly string[] }
  | { readonly op: 'round' | 'chamfer'; readonly name: string; readonly of: string; readonly edges: 'all' | 'upright' | 'top' | 'sharp'; readonly size: number }
  | { readonly op: 'thicken' | 'inset'; readonly name: string; readonly of: string; readonly size: number }
  | { readonly op: 'array'; readonly name: string; readonly of: string; readonly count: number; readonly step: Vec3; readonly turn: number }
  | { readonly op: 'along'; readonly name: string; readonly of: string; readonly path: PathRef; readonly gap: number; readonly fit: 'stretch' | 'centre' | 'cut' }
  | { readonly op: 'mirror'; readonly name: string; readonly of: string; readonly plane: readonly [Vec3, Vec3] }
  | { readonly op: 'bend' | 'twist' | 'taper'; readonly name: string; readonly of: string; readonly axis: Vec3; readonly amount: number }
  | { readonly op: 'smooth'; readonly name: string; readonly of: string; readonly levels: number }
  | {
      readonly op: 'part'
      readonly name: string
      readonly part: string
      readonly size: Vec3
      readonly values: Readonly<Record<string, number | string | boolean>>
      readonly at: Vec3
      readonly turn: Vec3
    }
  | { readonly op: 'finish'; readonly name: string; readonly of: string; readonly finish: string; readonly faces: 'all' | 'top' | 'sides' | 'bottom' | 'outside' | 'inside' }

/** A seeded draw. `normal` is [middle, spread], clipped to `low` and `high`; `pick` is [value, weight] pairs. */
export type Draw =
  | { readonly uniform: readonly [number, number]; readonly unit?: Unit }
  | { readonly logUniform: readonly [number, number]; readonly unit?: Unit }
  | { readonly normal: readonly [number, number]; readonly low: number; readonly high: number; readonly unit?: Unit }
  | { readonly pick: readonly (readonly [string | number, number])[] }

/**
 * Where a part goes: by an anchor of a shape already made, never a free x, y, z. An anchor is
 * `<shape>.top`, `.bottom`, `.front`, `.back`, `.left` or `.right`, or one its kit part names;
 * `floor` is what the object stands on. `corners` puts one copy at each corner of the named face.
 * A `gap` is a space written on purpose.
 *
 * A shape's name alone stands for one anchor, fixed by the placing word, so a place has one
 * meaning: `on` is its `top`; `under` its `bottom`; `against` its `back`; `in` and `beside` the
 * face their `side` names (`in` with no side: its middle); `from` and `to` its middle; `corners`
 * its `top`.
 */
export type Attach = (
  | { readonly on: string }
  | { readonly under: string }
  | { readonly in: string; readonly side?: 'front' | 'back' | 'left' | 'right' | 'top' }
  | { readonly against: string }
  | { readonly beside: string; readonly side: 'front' | 'back' | 'left' | 'right' }
  | { readonly from: string; readonly to: string }
  | { readonly corners: string; readonly inset: Num }
) & { readonly gap?: Loose<Vec3> }

/**
 * `repeat` names one counter and its [from, below]; `${i}` in a name is its number, and in `with`
 * `blade-*` is every shape so named. `when` keeps the step only where its condition holds.
 */
export interface Repeat {
  readonly repeat?: Readonly<Record<string, readonly [Num, Num]>>
  readonly when?: string
}
export type Values = Readonly<Record<string, Num | boolean>>

export type LetStep = { readonly let: string; readonly be: Num; readonly when?: string }
export type PartStep = {
  readonly part: string
  readonly name: string
  readonly size?: Loose<Vec3>
  readonly values?: Values
  readonly place?: Attach
  readonly slot?: string
} & Repeat
export type UseStep = { readonly use: string; readonly name: string; readonly values?: Values; readonly place?: Attach } & Repeat
export type RecipeStep = LetStep | PartStep | UseStep | (Loose<ShapeStep> & Repeat)

export interface RecipeInput {
  readonly start: Num
  readonly least?: number
  readonly most?: number
  readonly unit: Unit
}

export interface Recipe {
  readonly recipe: string
  readonly version: number
  readonly name: string
  /** Its family, for finding it. Left out for a one-off. */
  readonly family?: string
  /** The plan's exact size goes in, in metres, refused outside these ranges. Left out when the host gives the size. */
  readonly size?: { readonly width: readonly [number, number]; readonly depth: readonly [number, number]; readonly height: readonly [number, number] }
  readonly inputs?: Readonly<Record<string, RecipeInput>>
  /** Drawn once from the design seed: one design of the family. Each becomes a slider. */
  readonly design?: Readonly<Record<string, Draw>>
  /** [least, most], drawn for each placing from its own seed: a small squash, turn or offset. */
  readonly vary?: Readonly<Record<string, readonly [number, number]>>
  /** Materials by role ("cover", "legs"), filled from the style. */
  readonly slots?: Readonly<Record<string, string>>
  readonly steps: readonly RecipeStep[]
  /** Named places that others stand on or attach to: `{ sit: 'seat-*.top' }`. */
  readonly anchors?: Readonly<Record<string, string>>
  /** [expression, least, most]: ranges the made object must hold, from published human sizes. */
  readonly checks?: readonly (readonly [string, number, number])[]
  /** The name of the finished shape. */
  readonly out: string
}

/** A value an expression works out: a number, a word, or yes or no. */
export type Value = number | string | boolean

/** A placing with its names worked out and its gap in numbers. */
export type PlainAttach = Readonly<Record<string, string | number | Vec3>>

/** A kit part with its numbers worked out; its anchor is still to be solved by the shape kit. */
export interface PlainPart {
  readonly part: string
  readonly name: string
  readonly size?: Vec3
  readonly values: Readonly<Record<string, Value>>
  readonly place?: PlainAttach
  readonly slot?: string
}

/** Another recipe, with its values worked out. */
export interface PlainUse {
  readonly use: string
  readonly name: string
  readonly values: Readonly<Record<string, Value>>
  readonly place?: PlainAttach
}

/** What a recipe is worked out to: shape steps in numbers, kit parts and other recipes to make. */
export type PlainStep = ShapeStep | PlainPart | PlainUse
