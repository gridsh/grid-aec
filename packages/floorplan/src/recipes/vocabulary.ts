/**
 * The words of the set recipe language (SHP-7a): its step kinds and their fields, the kit's part
 * names, the anchors every shape has, and the closed lists a field takes a word from. The reader
 * checks a recipe against these and offers the nearest when a word is not among them.
 */

/**
 * What a field of a shape step holds, and what its numbers must be once worked out:
 *
 * - `name`: the shape the step makes; `of`: one shape made above; `with`: shapes made above,
 *   patterns allowed;
 * - `num`: any number; `positive`: above 0; `nonNegative`: 0 or more; `nonZero`: not 0;
 *   `count`: a whole number of 1 or more; `levels`: a whole number of 0 or more;
 * - `vec3`, `size3` (each above 0), `scale3` (none 0): three numbers;
 * - `profile`: a ring of points or a named profile with its size; `profiles`: two or more;
 *   `path`: points with whether they close, or an edge of the plan; `plane`: two points;
 *   `heights`: one number for each profile;
 * - `text`: a word, not checked here (a finish's name is the style's);
 * - a list of words: one of them.
 */
export type FieldSpec =
  | 'name'
  | 'of'
  | 'with'
  | 'num'
  | 'positive'
  | 'nonNegative'
  | 'count'
  | 'levels'
  | 'vec3'
  | 'size3'
  | 'scale3'
  | 'profile'
  | 'profiles'
  | 'path'
  | 'plane'
  | 'heights'
  | 'text'
  | readonly string[]

const EDGES = ['all', 'upright', 'top', 'sharp'] as const
const FACES = ['all', 'top', 'sides', 'bottom', 'outside', 'inside'] as const

/** Every shape step a recipe may write, with its fields in the order they are handed on. */
export const OPS: Readonly<Record<string, Readonly<Record<string, FieldSpec>>>> = {
  box: { name: 'name', size: 'size3', at: 'vec3' },
  place: { name: 'name', of: 'of', at: 'vec3', turn: 'vec3', scale: 'scale3' },
  push: { name: 'name', profile: 'profile', height: 'positive', taper: 'num' },
  sweep: { name: 'name', profile: 'profile', path: 'path', corners: ['mitre', 'round', 'square'] },
  turn: { name: 'name', profile: 'profile', degrees: 'num', rise: 'num' },
  loft: { name: 'name', profiles: 'profiles', heights: 'heights' },
  join: { name: 'name', of: 'of', with: 'with' },
  cut: { name: 'name', of: 'of', with: 'with' },
  overlap: { name: 'name', of: 'of', with: 'with' },
  round: { name: 'name', of: 'of', edges: EDGES, size: 'nonNegative' },
  chamfer: { name: 'name', of: 'of', edges: EDGES, size: 'nonNegative' },
  thicken: { name: 'name', of: 'of', size: 'num' },
  inset: { name: 'name', of: 'of', size: 'num' },
  array: { name: 'name', of: 'of', count: 'count', step: 'vec3', turn: 'num' },
  along: { name: 'name', of: 'of', path: 'path', gap: 'nonNegative', fit: ['stretch', 'centre', 'cut'] },
  mirror: { name: 'name', of: 'of', plane: 'plane' },
  bend: { name: 'name', of: 'of', axis: 'vec3', amount: 'num' },
  twist: { name: 'name', of: 'of', axis: 'vec3', amount: 'num' },
  taper: { name: 'name', of: 'of', axis: 'vec3', amount: 'num' },
  smooth: { name: 'name', of: 'of', levels: 'levels' },
  finish: { name: 'name', of: 'of', finish: 'text', faces: FACES },
}

/** Shape steps that make a shape from nothing: refused where only kit parts are allowed. */
export const RAW_OPS: readonly string[] = ['box', 'push', 'sweep', 'turn', 'loft']

/** The fields of the three other kinds of step. */
export const LET_FIELDS: readonly string[] = ['let', 'be', 'when']
export const PART_FIELDS: readonly string[] = ['part', 'name', 'size', 'values', 'place', 'slot', 'repeat', 'when']
export const USE_FIELDS: readonly string[] = ['use', 'name', 'values', 'place', 'repeat', 'when']
/** The fields every shape step may add to its own. */
export const STEP_EXTRAS: readonly string[] = ['repeat', 'when']

/** A recipe's own fields. */
export const RECIPE_FIELDS: readonly string[] = ['recipe', 'version', 'name', 'family', 'size', 'inputs', 'design', 'vary', 'slots', 'steps', 'anchors', 'checks', 'out']
export const INPUT_FIELDS: readonly string[] = ['start', 'least', 'most', 'unit']
export const UNITS: readonly string[] = ['m', 'deg', 'count', 'share']
export const DRAW_KINDS: readonly string[] = ['uniform', 'logUniform', 'normal', 'pick']

/** The anchors every shape has: the middles of its six faces. */
export const SHAPE_ANCHORS: readonly string[] = ['top', 'bottom', 'front', 'back', 'left', 'right']
/** What the object stands on, a place every placing may name. */
export const FLOOR = 'floor'

/** The placing words, and the fields that go with each. */
export const PLACINGS: readonly string[] = ['on', 'under', 'in', 'against', 'beside', 'from', 'corners']
export const ATTACH_FIELDS: readonly string[] = [...PLACINGS, 'to', 'side', 'inset', 'gap']
export const IN_SIDES: readonly string[] = ['front', 'back', 'left', 'right', 'top']
export const BESIDE_SIDES: readonly string[] = ['front', 'back', 'left', 'right']

export const ALONG: readonly string[] = ['room-floor', 'room-ceiling', 'wall-top', 'eaves', 'stair-edge', 'opening-edge']
/** The profiles a recipe may name until the library holds more. */
export const PROFILES: readonly string[] = ['circle', 'rectangle']

/** A part of the kit: its name, the anchors it names besides a shape's six, and its options. */
export interface PartWord {
  readonly name: string
  readonly anchors?: readonly string[]
  /** The options its `values` may set; unchecked when left out. */
  readonly options?: readonly string[]
}

/**
 * The kit's part names, as far as they are known today. Provisional: the kit's own data, which both
 * languages will read, replaces this list when it lands, through the reader's `parts` option.
 */
export const PART_WORDS: readonly PartWord[] = [
  'leg',
  'leg-tapered',
  'leg-turned',
  'sled',
  'pedestal',
  'castor',
  'glide',
  'rail',
  'apron',
  'frame-member',
  'panel',
  'upholstered-panel',
  'block',
  'slab',
  'board',
  'carcass',
  'door-leaf',
  'drawer-front',
  'door-front',
  'shelf',
  'handle',
  'knob',
  'hinge',
  'slats',
  'cane',
  'rattan',
  'shell-seat',
  'cushion',
  'bolster',
  'shade',
  'tap',
  'bowl',
  'drape',
  'fold',
  'cord',
  'pot',
  'beam',
  'post',
  'leaf-card',
  'branch',
  'grass-tuft',
].map((name) => ({ name }))
