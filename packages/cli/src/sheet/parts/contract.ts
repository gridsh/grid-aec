/**
 * SHT-79: the part contract. A drawing part is one of Grid's drawings for a page someone else
 * composes: drawn at the scale asked, in paper millimetres from 0,0, holding the drawing's ink and
 * nothing round it (no title, scale bar, north point, frame or margin), in black and white, with
 * the pens and text heights of the drafting table at its scale. Beside it go its anchors: its
 * size, the map from plan metres to its millimetres, the north on the paper and where each layer
 * drawn falls, so the page can be annotated next to what Grid drew.
 *
 * This file holds the shapes only; `planPart.ts` draws the plan parts. SHT-80: elevations,
 * sections, the roof plan, the site plan and a room's wall are drawn on the same contract
 * (`elevationPart.ts`, `sectionPart.ts`, `roofPart.ts`, `sitePart.ts`, `interiorPart.ts`).
 */
import type { Matrix, PartTurn } from './transform'

/** The kinds of part. */
export const PART_KINDS = ['plan', 'elevation', 'section', 'roof', 'site', 'interior'] as const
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

/** SHT-80: the sides an elevation looks at: the drawing's top (n), right, bottom and left. */
export const ELEVATION_SIDES = ['n', 'e', 's', 'w'] as const
export type ElevationSide = (typeof ELEVATION_SIDES)[number]

/** SHT-80: where an elevation's or a section's levels are written: nowhere, or beside one end of the building or both. */
export const PART_LEVEL_SIDES = ['none', 'left', 'right', 'both'] as const
export type PartLevelSides = (typeof PART_LEVEL_SIDES)[number]

/** SHT-80: the chains an elevation, a section or a room's wall draws, by what they measure. */
export const SIDE_CHAIN_KINDS = ['overall', 'grids', 'openings', 'heights'] as const
export type SideChainKind = (typeof SIDE_CHAIN_KINDS)[number]

/**
 * SHT-80: a chain asked of an elevation, a section or a room's wall: `side` is the drawing's own,
 * `s` under it, `n` over it, `w` up its left end and `e` up its right.
 */
export interface SideChainAsked {
  readonly kind: SideChainKind
  readonly side: ChainSide
}

/** SHT-80: the layers of an elevation. Its faces, doors and windows are always drawn. */
export interface ElevationLayers {
  /** The ground line, across the facade. On when left out. */
  readonly ground?: boolean
  /** The levels of the floors, roofs, ground and the site's datums: `none` (the default), `left`, `right` or `both`. */
  readonly levels?: PartLevelSides
  /** The structural grids that meet the side, each line with its name in a bubble over the building. Off when left out. */
  readonly grids?: boolean
  /** The dimension chains, each by kind and side. None when left out. */
  readonly chains?: readonly SideChainAsked[]
  /** Each door's and window's tag under it, as the schedules list it. Off when left out. */
  readonly openingTags?: boolean
  /** The hinge and opening-direction lines on the doors and windows. Off when left out. */
  readonly openingMarks?: boolean
  /** The walls' materials and the roof's covering, drawn as they lie. On when left out. */
  readonly materials?: boolean
  /** The sentence under it naming its side. Off when left out. */
  readonly caption?: boolean
}

/** SHT-80: the layers of a section. Its cut and what is seen beyond it are always drawn. */
export interface SectionLayers {
  readonly ground?: boolean
  readonly levels?: PartLevelSides
  readonly grids?: boolean
  readonly chains?: readonly SideChainAsked[]
  /** Each door's and window's tag the line cuts, over its head. Off when left out. */
  readonly openingTags?: boolean
  /** The cut's hatches and the layers of its build-ups. On when left out. */
  readonly materials?: boolean
  /** The sentence under it saying where its line runs. Off when left out. */
  readonly caption?: boolean
  /** Under a sloped roof, each room's headroom bands. Off when left out. */
  readonly headroom?: boolean
  /** Each stated build-up the line cuts, named with its layers beside the building, a leader to it. Off when left out. */
  readonly buildUps?: boolean
}

/** SHT-80: the layers of one wall of a room seen from inside. Its face, openings and outline are always drawn. */
export interface InteriorLayers {
  /** The finishes on the face, each band named. On when left out. */
  readonly materials?: boolean
  /** The fixtures and furniture against the face. On when left out. */
  readonly furniture?: boolean
  readonly chains?: readonly SideChainAsked[]
  /** The room and the way the wall looks, under it. Off when left out. */
  readonly caption?: boolean
}

/** SHT-80: the layers of the roof plan. Its roofs and their lines are always drawn. */
export interface RoofLayers {
  /** The walls below, dashed. On when left out. */
  readonly walls?: boolean
  /** An arrow down each slope with its pitch. On when left out. */
  readonly falls?: boolean
  /** The gutters and downpipes the plan states. On when left out. */
  readonly drainage?: boolean
  /** The eaves' dimensions on the south and west. Off when left out. */
  readonly dimensions?: boolean
}

/** SHT-80: the layers of the site plan. The plot, the buildings and the streets are always drawn. */
export interface SiteLayers {
  /** The neighbours round the plot. On when left out. */
  readonly neighbours?: boolean
  /** The set-back lines, with their figures. On when left out. */
  readonly setbacks?: boolean
  /** The buildings', streets' and neighbours' names. On when left out. */
  readonly names?: boolean
  /** The plot's sides with their lengths and bearings, and the ties from the building to the boundary. Off when left out. */
  readonly dimensions?: boolean
  /** The spot levels and the ways in. Off when left out. */
  readonly spotLevels?: boolean
}

/** SHT-80: an elevation part asked for. */
export interface ElevationPartRequest {
  readonly kind: 'elevation'
  /** The side it looks at: n, e, s or w, or north, east, south or west, the drawing's top first. */
  readonly side: string
  readonly scale: number
  /** 0 when left out: an elevation stands on its ground line. */
  readonly turn?: 0
  readonly layers?: ElevationLayers
}

/** SHT-80: a section part asked for. */
export interface SectionPartRequest {
  readonly kind: 'section'
  /** The section, by the name its marks carry on the plans: A, B. */
  readonly section: string
  readonly scale: number
  readonly turn?: 0
  readonly layers?: SectionLayers
}

/** SHT-80: the roof plan asked for: every roof seen from above. */
export interface RoofPartRequest {
  readonly kind: 'roof'
  readonly scale: number
  readonly turn?: PartTurn
  readonly layers?: RoofLayers
}

/** SHT-80: the site plan asked for: the plot and what stands on it and round it. */
export interface SitePartRequest {
  readonly kind: 'site'
  readonly scale: number
  readonly turn?: PartTurn
  readonly layers?: SiteLayers
}

/** SHT-80: one wall of a room seen from inside. */
export interface InteriorPartRequest {
  readonly kind: 'interior'
  readonly room: string
  /** The wall, by the way it looks out of the room (a compass point) or its id. */
  readonly wall: string
  readonly scale: number
  readonly turn?: 0
  readonly layers?: InteriorLayers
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

export type PartRequest = PlanPartRequest | ElevationPartRequest | SectionPartRequest | RoofPartRequest | SitePartRequest | InteriorPartRequest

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

/**
 * SHT-80: where an elevation's, a section's or a room's wall's layers fall, in part millimetres. A
 * layer not drawn is left out.
 */
export interface SideAnchors {
  /** The box of the drawing itself in the part: the facade, the cut or the face, without what is drawn beside it. The part is larger by what its layers draw outside it. */
  readonly drawing: PartBox
  /** How far the part reaches past the drawing's box on each side, in millimetres. */
  readonly beyond: { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number }
  /** The ground line: where it meets the drawing's two ends. Null on a room's wall, or when the ground line is off. */
  readonly ground: { readonly y: number; readonly from: PartPoint; readonly to: PartPoint } | null
  /** Each door, window and opening seen or cut: its schedule mark and the box round it. */
  readonly openings: readonly { readonly id: string; readonly type: string; readonly mark: string | null; readonly box: PartBox }[]
  /** Each level written: its words, its level in metres, its height on the part, the ends of its datum line, its side, and where its words stand. */
  readonly levels?: readonly { readonly text: string; readonly value: number; readonly y: number; readonly ends: readonly [number, number]; readonly side: 'left' | 'right'; readonly at: PartPoint }[]
  /** Each grid line drawn: its grid, its name, where it stands across and its bubble. */
  readonly grids?: readonly { readonly grid: string; readonly name: string; readonly x: number; readonly bubble: PartPoint }[]
  /** Each chain asked for: its kind and side, and each figure's text and where it stands. */
  readonly chains?: readonly { readonly kind: SideChainKind; readonly side: ChainSide; readonly figures: readonly { readonly text: string; readonly at: PartPoint }[] }[]
  /** Each opening tag written: the opening and its tag, and where the tag stands. */
  readonly tags?: readonly { readonly id: string; readonly tag: string; readonly at: PartPoint }[]
  /** A section's floors cut: each floor's level line, its height on the part and where it runs across. */
  readonly floors?: readonly { readonly floor: string; readonly name: string; readonly level: number; readonly y: number; readonly from: number; readonly to: number }[]
  /** A section's roofs cut: each roof's top, and its eaves and ridge where it is sloped, on the part. */
  readonly roofs?: readonly { readonly floor: string; readonly line: 'top' | 'eaves' | 'ridge'; readonly level: number; readonly y: number; readonly from: number; readonly to: number }[]
  /** Each build-up note: the build-up, its lines as written, where its first line stands and the point its leader marks. */
  readonly buildUps?: readonly { readonly id: string; readonly name: string; readonly lines: readonly string[]; readonly at: PartPoint; readonly leader: PartPoint }[]
  /** The caption, its words and where they stand. */
  readonly caption?: { readonly text: string; readonly at: PartPoint }
}

/** SHT-80: where the roof plan's layers fall, in part millimetres. */
export interface RoofAnchors {
  /** Each roof: the floor it covers and the box round it. */
  readonly roofs: readonly { readonly floor: string; readonly box: PartBox }[]
  /** Each fall's arrow: its pitch in degrees and where its middle stands. */
  readonly falls?: readonly { readonly pitch: number; readonly at: PartPoint }[]
}

/** SHT-80: where the site plan's layers fall, in part millimetres. */
export interface SiteAnchors {
  /** The box round the plot, or null when the plan states none. */
  readonly plot: PartBox | null
  /** Each building on the plot: its id and the box round it. */
  readonly buildings: readonly { readonly id: string; readonly box: PartBox }[]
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
  /**
   * The frame drawn, in plan metres (y up), before the turn. SHT-80: for an elevation, a section
   * or a room's wall, in the drawing's own metres: x across it from its left, y up from the datum.
   */
  readonly frame: { readonly minX: number; readonly minY: number; readonly maxX: number; readonly maxY: number }
  /** The map from plan metres (SHT-80: or the drawing's own metres) to part millimetres: x_mm = a·x + c·y + e, y_mm = b·x + d·y + f. */
  readonly transform: Matrix
  /** Degrees clockwise from the paper's up to the plan's north; null when the plan states no north. */
  readonly north: number | null
  /** The layers drawn, by name, with what each was asked as. */
  readonly layers: Readonly<Record<string, unknown>>
  readonly anchors: PlanAnchors | SideAnchors | RoofAnchors | SiteAnchors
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
  // SHT-80: the other kinds' layers.
  drawing: 'grid-layer-drawing',
  ground: 'grid-layer-ground',
  openingMarks: 'grid-layer-opening-marks',
  materials: 'grid-layer-materials',
  caption: 'grid-layer-caption',
  headroom: 'grid-layer-headroom',
  buildUps: 'grid-layer-build-ups',
  falls: 'grid-layer-falls',
  drainage: 'grid-layer-drainage',
  dimensions: 'grid-layer-dimensions',
  neighbours: 'grid-layer-neighbours',
  setbacks: 'grid-layer-setbacks',
  spotLevels: 'grid-layer-spot-levels',
} as const
export type LayerName = keyof typeof LAYER_CLASS
