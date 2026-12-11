/**
 * SHT-79: the part contract. A drawing part is one of Grid's drawings for a page someone else
 * composes: drawn at the scale asked, in paper millimetres from 0,0, holding the drawing's ink and
 * nothing round it (no title, scale bar, north point, frame or margin), in black and white, with
 * the pens and text heights of the drafting table at its scale. Beside it go its anchors: its
 * size, the map from plan metres to its millimetres, the north on the paper and where each layer
 * drawn falls, so the page can be annotated next to what Grid drew.
 *
 * This file holds the shapes only; `planPart.ts` draws the plan parts. Other kinds of part are
 * drawn on the same contract.
 */
import type { Matrix, PartTurn } from './transform'

/** The kinds of part. */
export const PART_KINDS = ['plan'] as const
export type PartKind = (typeof PART_KINDS)[number]

/** The least and most N of a part's 1:N. */
export const PART_SCALE_LEAST = 1
export const PART_SCALE_MOST = 1000

/** What frames a plan part: the floor's own drawing, or every floor's at once, so floors register. */
export const PART_FRAMES = ['building', 'floors'] as const
export type PartFrame = (typeof PART_FRAMES)[number]

/** A plan part's levels: none, the floor's once, or each room's. */
export const PART_LEVELS = ['none', 'floor', 'room'] as const
export type PartLevels = (typeof PART_LEVELS)[number]

/** The chains a plan part draws, by what they measure. */
export const CHAIN_KINDS = ['overall', 'grids', 'openings'] as const
export type ChainKind = (typeof CHAIN_KINDS)[number]

/** The sides of the plan a chain runs along: its top, right, bottom and left as the plan is drawn unturned, y up. */
export const CHAIN_SIDES = ['n', 'e', 's', 'w'] as const
export type ChainSide = (typeof CHAIN_SIDES)[number]

export interface ChainAsked {
  readonly kind: ChainKind
  readonly side: ChainSide
}

/** The layers of a plan part. Walls, openings and door swings are always drawn. */
export interface PlanLayers {
  /** Each room's name. On when left out. */
  readonly names?: boolean
  /** Each room's area under its name. Off when left out. */
  readonly areas?: boolean
  /** `none` (the default), `floor`: the floor's level once, or `room`: each room's. */
  readonly levels?: PartLevels
  /** Each door's and window's mark, as the schedules give it (D1, W1). Off when left out. */
  readonly openingTags?: boolean
  /** Each wall segment's tag. Off when left out. */
  readonly wallTags?: boolean
  /** Each room's number in its box, as the room schedule gives it. Off when left out. */
  readonly roomNumbers?: boolean
  /** The plan's structural grids, each line with its name in a bubble at both ends. Off when left out; nothing where the plan has none. */
  readonly grids?: boolean
  /** The dimension chains, each by kind and side. None when left out. */
  readonly chains?: readonly ChainAsked[]
  /**
   * The plan's section cuts, each marked with its name; true for the names alone, or the sheet
   * each is drawn on, by name (`{ "A": "A-301" }`), written under its name. Off when left out.
   */
  readonly sections?: boolean | Readonly<Record<string, string>>
  /** The fixtures and furniture. On when left out. */
  readonly furniture?: boolean
  /** A number by each fixture and piece of furniture, one number for each kind. Off when left out. */
  readonly furnitureNumbers?: boolean
}

/** A plan part asked for. */
export interface PlanPartRequest {
  readonly kind: 'plan'
  /** The floor, by id; the ground floor when left out. */
  readonly floor?: string
  /** N in 1:N, a whole number from 1 to 1000. */
  readonly scale: number
  /** `floors` (the default) or `building`. */
  readonly frame?: PartFrame
  /** Degrees clockwise on the paper; 0 when left out. */
  readonly turn?: PartTurn
  readonly layers?: PlanLayers
}

export type PartRequest = PlanPartRequest

/** A point in part millimetres, from the part's top left, y down. */
export interface PartPoint {
  readonly x: number
  readonly y: number
}

/** A box in part millimetres. */
export interface PartBox {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** Where each layer drawn falls, in part millimetres. A layer not drawn is left out. */
export interface PlanAnchors {
  /** Each room of the floor: its name, where its name is drawn (or would be), and its area in square metres. */
  readonly rooms: readonly { readonly id: string; readonly name: string; readonly label: PartPoint; readonly area: number }[]
  /** Each door, window and opening: its schedule mark and the box round it. */
  readonly openings: readonly { readonly id: string; readonly type: string; readonly mark: string | null; readonly box: PartBox }[]
  /** Each grid line drawn: its name, both ends of the line as drawn, and the middle of each bubble. */
  readonly grids?: readonly { readonly grid: string; readonly name: string; readonly from: PartPoint; readonly to: PartPoint; readonly bubbles: readonly PartPoint[] }[]
  /** Each chain asked for: its kind and side, and each figure's text and where it stands. */
  readonly chains?: readonly { readonly kind: ChainKind; readonly side: ChainSide; readonly figures: readonly { readonly text: string; readonly at: PartPoint }[] }[]
  /** Each section mark: its name, the sheet written under it, where each head stands and the way it looks. */
  readonly sections?: readonly { readonly name: string; readonly sheet: string | null; readonly heads: readonly PartPoint[]; readonly looking: PartPoint }[]
  /** Each level written: its text, where it stands, and the room it is of. */
  readonly levels?: readonly { readonly text: string; readonly at: PartPoint; readonly room: string; readonly level: number }[]
  /** Each fixture and piece of furniture numbered: its id, kind, number and where the number stands. */
  readonly furniture?: readonly { readonly id: string; readonly kind: string; readonly number: number; readonly at: PartPoint }[]
}

/** What a part is and where its layers fall: the `.part.json` beside the SVG. */
export interface PartAnchors {
  /** What the part is: its kind and what, as `plan:ground`. */
  readonly part: string
  /** The plan's revision the part was drawn from (CMD-41): the first 12 hex digits of the SHA-256 of the plan file's text. */
  readonly plan: string
  /** N in 1:N. */
  readonly scale: number
  readonly turn: PartTurn
  /** The part's size in millimetres. */
  readonly size: { readonly width: number; readonly height: number }
  /** The frame drawn, in plan metres (y up), before the turn. */
  readonly frame: { readonly minX: number; readonly minY: number; readonly maxX: number; readonly maxY: number }
  /** The map from plan metres to part millimetres: x_mm = a·x + c·y + e, y_mm = b·x + d·y + f. */
  readonly transform: Matrix
  /** Degrees clockwise from the paper's up to the plan's north; null when the plan states no north. */
  readonly north: number | null
  /** The layers drawn, by name, with what each was asked as. */
  readonly layers: Readonly<Record<string, unknown>>
  readonly anchors: PlanAnchors
}

/** A part: its SVG file's text and its anchors. */
export interface Part {
  readonly svg: string
  readonly anchors: PartAnchors
}

/** The class each layer's elements carry in a part's SVG. */
export const LAYER_CLASS = {
  walls: 'grid-layer-walls',
  openings: 'grid-layer-openings',
  swings: 'grid-layer-swings',
  names: 'grid-layer-names',
  areas: 'grid-layer-areas',
  levels: 'grid-layer-levels',
  openingTags: 'grid-layer-opening-tags',
  wallTags: 'grid-layer-wall-tags',
  roomNumbers: 'grid-layer-room-numbers',
  grids: 'grid-layer-grids',
  chains: 'grid-layer-chains',
  sections: 'grid-layer-sections',
  furniture: 'grid-layer-furniture',
  furnitureNumbers: 'grid-layer-furniture-numbers',
} as const
export type LayerName = keyof typeof LAYER_CLASS
