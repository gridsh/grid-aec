/**
 * A facade as a picture (LVL-8): one side of the building, every floor stacked at its level, drawn
 * from the faces the core works out (`planFacade`), and nothing worked out here.
 *
 * It is drawn through the same looks as the plan (SHT-1), with the look's own line weights: in the
 * technical look, millimetres on paper from the pen set chosen by the scale; in the working look,
 * screen pixels. Heaviest first: the ground, then the facade's outline against the sky, then the
 * edges of each face, lighter the further back it stands (`tier`); doors, windows and the floor
 * marks finest. SHT-50: each face's lines grey and its fill takes a wash by how far back it stands,
 * and on a drawing at a paper scale its shadows are drawn with it. The faces are drawn farthest first, each filled, so a nearer face hides what stands
 * behind it; what lies under the ground is covered by the paper.
 *
 * VEW-84: the ground, each floor, a roof's eaves and ridge or its top, and each parapet's top are
 * marked beside the building as a section's levels are (`levelMarks.ts`), each on a datum line
 * back to what it marks, on the side it stands, and staggered clear of the next.
 *
 * SHT-33: asked for (`dimensions`), its dimension chains up its left side and under the ground line
 * (`facadeDimensions.ts`).
 *
 * SHT-80: a roof of standing seam has its seams drawn down the slope (`facadeMaterials.ts`), and a
 * drawing part may ask for its level marks on a side of its choosing, its caption and its opening
 * marks left off, its openings tagged and its ground line no longer than the facade; each left out
 * is drawn as before.
 *
 * Pure: no DOM, no React. `pictureToSvg` writes it out with the label (MSG-3), as it does a plan.
 */
import type { Phase } from '@ongrid/floorplan/types/floorplan'
import { PHASE_COLOURS } from './phaseColour'
import { phaseSideOf, withFacadePhases } from './phaseSides'
import type { Bounds, FacadeChain, FacadeChainOptions } from '@ongrid/floorplan/geometry'
import { facadeChains, facadeGroundAt, facadeGroundLine, hatchLines, levelText, limit, partPhases, planFacade, withPatterns, type Facade, type FacadeFace, type FacadeMarkKind, type FacadeOpening, type FacadeRect, type FacadeSide, type PlanState } from '@ongrid/floorplan/geometry'
import { curtainWallNodes } from './curtainWall'
import { facadeFigures } from '@ongrid/floorplan/figures/drawings'
import type { Box, FigureSettings } from '@ongrid/floorplan/figures/types'
import { figureNodes, linesOutside, modelLineNodes, modelLines, modelLinesFor, withoutEdges, wordBoxes, type ModelLines } from './modelLines'
import { fitTo } from '../canvas2d/viewport'
import type { LinePart, Look } from './look'
import { TEXT_PX, lengthText, lineMetres, paperScaleOf } from './look'
import type { Picture, PictureOptions } from './planSvg'
import { DEFAULT_WIDTH, displayOfPicture, lookOf, pictureToSvg } from './planSvg'
import type { SvgChild, SvgNode } from './svgNode'
import { el } from './svgNode'
import { guardNodes } from './guardShapes'
import type { Language, MessageKey } from '@ongrid/floorplan/messages'
import { openingMarkNodes, openingTagNodes } from './facadeOpeningMarks'
import { levelMarksBeside, levelMarksWidth, levelSidesAs, type LevelMarkInput, type LevelSidesAsked } from './levelMarks'
import { datumLevels, datumLineNodes, datumMarkInputs } from './datumLines'
import { aroundChains, captionDrop, facadeChainGroup } from './facadeDimensions'
import { said } from '@ongrid/floorplan/messages'
import { ENGLISH_WORDS, drawingText, wordsOf, type DrawingWords } from './words'
import { METRES, type Display } from '@ongrid/floorplan/types/units'
import { elevationTitle, scaleBand } from './sideTitle'
import { highestLimit, limitLineNodes, type LimitLineInput } from './limitLines'
import { keysTogether, usesKeyBand, wallUses } from './useColour'
import type { RoomUse } from '@ongrid/floorplan/types/floorplan'
import { balustradeParts } from './facadeBalconies'
import { facadeMaterialDrawing, roofSeamLines, standingSeamFloors, type FacadeMaterialDrawing } from './facadeMaterials'
import { stackBands } from './writing'
import { depthFill, depthInk, shadowNodes, shadowsByFace } from './facadeDepth'
import { gridHeadroomMetres, gridMarkNodes } from './gridMarks'

export interface FacadePictureOptions {
  /** Which side of the drawing: north is the top of the drawing (+y), as `grid describe` says. */
  readonly side: FacadeSide
  /** Width in pixels. 1200 by default. */
  readonly width?: number
  /** Height in pixels. By default it follows the facade's shape. */
  readonly height?: number
  /** A named look (SHT-1), as for a plan: `working` by default. */
  readonly look?: PictureOptions['look']
  /** N in 1:N, for a look whose lines are in millimetres on paper. The picture's own when left out. */
  readonly paperScale?: number
  /** MSG-11: the language of its words; the plan's own display language when left out. */
  readonly language?: Language
  /** VEW-20: the units its levels are written in; the plan's own display when left out. */
  readonly display?: Display
  /**
   * VEW-92: drawn at this paper scale (N in 1:N) as a drawing of a set: a band under it with its
   * planner's title ("North (front) elevation 1:100") and a scale bar. The caller sizes the
   * picture to the scale; nothing is added when left out.
   */
  readonly heading?: { readonly scale: number }
  /** ARE-100: the person's height limit, a dashed line at each level it reaches over the floors it is for. None when left out. */
  readonly limits?: readonly LimitLineInput[]
  /** SHT-45: `use` tints each face by the use of the room behind its wall, with the uses in a key under it. Plain when left out. */
  readonly colourBy?: 'use'
  /**
   * SHT-50: the shadows the faces cast, light from the upper left at 45 degrees (`facadeShadows`):
   * under the eaves, in the reveals, below a parapet and on a face set back behind a nearer one. On
   * by default when the picture is drawn at a paper scale, as a drawing of a set is.
   */
  readonly shadows?: boolean
  /** SHT-40: on a plan with phases, the building before the work or after it (the default), its work marked and keyed (`phaseSides.ts`). */
  readonly state?: PlanState
  /** SHT-33: its dimension chains, with the doors' and windows' when asked; none when left out. */
  readonly dimensions?: FacadeChainOptions
  /**
   * The line crate to draw the edges with, from the building's 3D model exactly as seen
   * (`modelLines.ts`); left out or none, the faces' own edges. Used only as built.
   */
  readonly lines?: ModelLines
  /** Scale figures on the ground, at the entrance and on the balconies, in the finest pen; none when left out. */
  readonly figures?: FigureSettings
  /** SHT-80: the side the level marks stand on: `auto` (the default), each on its part's side; or `left`, `right` or `both`. */
  readonly levelSides?: LevelSidesAsked
  /** SHT-80: the sentence under the facade naming its side; on when left out. */
  readonly caption?: boolean
  /** SHT-80: how far the ground line runs past the facade at each end, in metres; a share of its width when left out. */
  readonly groundRun?: number
  /** SHT-80: the hinge and opening-direction lines on the doors and windows (SHT-39); on when left out. */
  readonly openingMarks?: boolean
  /** SHT-80: each door's and window's tag by its id, written under it; none when left out. */
  readonly openingTags?: ReadonlyMap<string, string>
}

/** SHT-80: what a drawing part asks of the scene besides today's: each left out is drawn as before. */
export interface FacadeSceneParts {
  readonly levelSides?: LevelSidesAsked
  readonly caption?: boolean
  readonly groundRun?: number
  readonly openingMarks?: boolean
  readonly openingTags?: ReadonlyMap<string, string>
  /** The floors whose roof is of standing seam, its seams drawn down the slope. */
  readonly seams?: ReadonlySet<string>
}

/** A facade laid out as a picture, with the facade it draws and SHT-33 the chains drawn on it. */
export interface FacadePicture extends Picture {
  readonly facade: Facade
  readonly chains: readonly FacadeChain[]
}

/** SHT-33: the chains a facade is framed for, at a zoom, with the words its level marks are written in. */
export interface FacadeChained {
  readonly chains: readonly FacadeChain[]
  readonly metresPerPixel: number
  readonly words?: DrawingWords
  readonly units?: Display
}

/** The line part of a face's edges, by how far back it stands. */
const TIER_PARTS: readonly LinePart[] = ['elevationNear', 'elevationBack', 'elevationFar']

/**
 * VEW-12: how far apart a roof's covering is drawn, its courses level along the eaves: in
 * millimetres on paper in a look whose lines are on paper, in pixels on the screen.
 */
const COURSE_MM = 1.5
const COURSE_PX = 6
/** VEW-12: how deep a gutter is drawn along the eaves, in metres, at the top of the fascia. */
const GUTTER_DEPTH = 0.12
/** SHT-49: a dash and the gap after it, in pixels, for what lies under the ground. */
const BELOW_DASH_PX = 6
const BELOW_GAP_PX = 4

/**
 * VEW-63: a window's glass on a facade: the look's window tone, or this pale grey where the look's
 * windows are the paper itself (the technical look), so the glass still reads apart from its frame.
 */
const GLASS_ON_PAPER = '#e4e4e4'

/** The share of the facade's width the level marks and their words take on its right, and on its left when one stands there. */
const LEVEL_ROOM = 0.25
/** How far the ground line runs past the facade at each end, as a share of its width, and at least. */
const GROUND_RUN = 0.06
const GROUND_RUN_LEAST = 0.5
/** How much ground, and how much sky, the picture frames, in metres. */
const BELOW = 0.6
const ABOVE = 0.4
/** ARE-100: the room a height limit's words take over its line, in metres. */
const LIMIT_ROOM = 0.8

/**
 * The parts of the drawing a facade frames, in plan screen terms (`u` across, `z` up). SHT-23: a
 * sheet reads it to draw every side at one scale. SHT-33: with the room its chains take, when given.
 */
export function facadeFraming(facade: Facade, limits?: readonly LimitLineInput[], chained?: FacadeChained, levels: LevelSidesAsked = 'auto'): Bounds {
  const extent = facade.extent ?? { u0: 0, u1: 10, bottom: facade.ground.level, top: facade.ground.level + 3 }
  const span = Math.max(extent.u1 - extent.u0, 1)
  const run = Math.max(span * GROUND_RUN, GROUND_RUN_LEAST)
  // CNT-49: on a slope, the lowest of the ground line's ends.
  // VEW-84: room on the left too when a mark stands there.
  const leftRoom = facadeSides(facade, ENGLISH_WORDS, METRES, levels).left.length > 0 ? span * LEVEL_ROOM : 0
  // VEW-86: on a profile, the lowest of its points along the line.
  // ARE-91: and every named datum of the site, above or below the building.
  const datums = datumLevels(facade)
  const min = { x: extent.u0 - run - leftRoom, y: Math.min(facade.ground.level, ...datums, ...facadeGroundLine(facade, extent.u0 - run, extent.u1 + run).map(([, z]) => z)) - BELOW }
  // ARE-100: up to a height limit's line and its words, when one is drawn above the building.
  const highest = highestLimit(limits)
  const max = { x: extent.u1 + run + span * LEVEL_ROOM, y: Math.max(Math.max(extent.top, ...datums) + ABOVE, highest === null ? -Infinity : highest + LIMIT_ROOM) + gridHeadroomMetres(facade.gridMarks, span) }
  const base = { min, max, width: max.x - min.x, height: max.y - min.y }
  return chained === undefined ? base : aroundChains(base, facade, chained.chains, levelMarksWidth(facadeSides(facade, chained.words, chained.units, levels).left), chained.metresPerPixel)
}

/** Text in pixels, at a point of the picture: it reads the same at any size. */
function textNode(look: Look, x: number, y: number, unitsPerPixel: number, words: string, part: string, anchor: 'start' | 'end' = 'start'): SvgNode {
  return el('g', { 'data-part': part, transform: `translate(${lengthText(x)} ${lengthText(y)}) scale(${lengthText(unitsPerPixel)})` }, [
    el('text', { x: 0, y: 0, fill: look.colors.labelSoft, 'font-family': look.colors.font, 'font-size': TEXT_PX.dimension, 'text-anchor': anchor }, [words])
  ])
}

/** The way a facade is named under it: its side, and the way that side faces when the plan says (MSG-11: `drawing.facade.*`). */
export function facadeCaption(facade: Facade, words: DrawingWords = ENGLISH_WORDS): string {
  return drawingText(words, 'drawing.facade.caption', {
    facade: said(`drawing.facade.name.${facade.side}`),
    side: said(`drawing.facade.side.${facade.side}`),
    compass: facade.compass === null ? '' : said('drawing.facade.compass', { faces: said(`describe.way.${facade.compass.faces}`) }),
    ground: facade.ground.stated ? '' : said('drawing.facade.noGround')
  })
}

/**
 * The elements of a facade, in plan screen terms: `x` is `u`, across the facade, and `y` is minus
 * the height, as SVG runs down the page. Widths in metres from the look's lines at this zoom.
 */
export function facadeScene(facade: Facade, look: Look, metresPerPixel: number, paperScale?: number, words: DrawingWords = ENGLISH_WORDS, units: Display = METRES, phases?: ReadonlyMap<string, Phase>, limits?: readonly LimitLineInput[], tints?: ReadonlyMap<string, string>, materials?: FacadeMaterialDrawing, shadows = false, chains: readonly FacadeChain[] = [], asked: FacadeSceneParts = {}): SvgNode[] {
  const lines = lineMetres(look, metresPerPixel, paperScale)
  const width = (part: LinePart): string => lengthText(lines.width(part))
  const nodes: SvgNode[] = []
  const frame = facadeFraming(facade, undefined, undefined, asked.levelSides)
  const extent = facade.extent
  if (extent === null) {
    nodes.push(textNode(look, frame.min.x + frame.width / 2, -(facade.ground.level + 1.5), metresPerPixel, drawingText(words, 'drawing.facade.empty', { side: said(`drawing.facade.side.${facade.side}`) }), 'facade-empty', 'start'))
    return nodes
  }

  const courseSpacing = look.lines.unit === 'mm' ? (COURSE_MM * (paperScale ?? paperScaleOf(metresPerPixel))) / 1000 : COURSE_PX * metresPerPixel
  // VEW-12: a roof's plane with its covering and its lines, a band along its eaves with its gutter.
  const roofParts = (face: FacadeFace, ink: string): SvgNode[] => {
    const parts: SvgNode[] = []
    if (face.kind === 'roof-plane') {
      const ring = face.outline.map(([u, z]) => ({ x: u, y: z }))
      // SHT-80: a standing seam's seams run down the slope; any other covering's courses lie level along the eaves.
      const seamed = asked.seams?.has(face.floor) === true
      const covering = seamed ? roofSeamLines(face, courseSpacing) : hatchLines(ring, courseSpacing, 0)
      for (const [a, b] of covering) {
        parts.push(el('line', { 'data-part': seamed ? 'facade-roof-seam' : 'facade-roof-course', x1: lengthText(a.x), y1: lengthText(-a.y), x2: lengthText(b.x), y2: lengthText(-b.y), stroke: ink, 'stroke-width': width('elevationOpening') }))
      }
      for (const line of face.roofLines) {
        const main = line.kind === 'ridge' || line.kind === 'hip'
        parts.push(
          el('line', {
            'data-part': `facade-roof-${line.kind}`,
            x1: lengthText(line.from[0]),
            y1: lengthText(-line.from[1]),
            x2: lengthText(line.to[0]),
            y2: lengthText(-line.to[1]),
            stroke: ink,
            'stroke-width': width(main ? 'elevationNear' : TIER_PARTS[face.tier]!),
            'stroke-linecap': 'round'
          })
        )
      }
    }
    if (face.kind === 'roof' && face.edge === 'eaves') {
      const depth = Math.min(GUTTER_DEPTH, face.top - face.bottom)
      parts.push(
        el('rect', {
          'data-part': 'facade-gutter',
          x: lengthText(face.u0),
          y: lengthText(-face.top),
          width: lengthText(face.u1 - face.u0),
          height: lengthText(depth),
          fill: look.colors.paper,
          stroke: ink,
          'stroke-width': width(TIER_PARTS[face.tier]!)
        })
      )
    }
    return parts
  }

  // VEW-63: a window as the core sees it: its head over the hole, the hole, its lights in the glass
  // tone, the members of its frame and sashes farthest first, and its sill last, standing in front.
  const glass = look.colors.window === look.colors.paper ? GLASS_ON_PAPER : look.colors.window
  const box = (part: string, r: FacadeRect, fill: string, ink: string): SvgNode =>
    el('rect', { 'data-part': part, x: lengthText(r.u0), y: lengthText(-r.top), width: lengthText(r.u1 - r.u0), height: lengthText(r.top - r.bottom), fill, stroke: ink, 'stroke-width': width('elevationOpening') })
  const newWork = (id: string | null): string | undefined => id !== null && phases?.get(id) === 'new' ? PHASE_COLOURS.new : undefined
  const windowParts = (opening: FacadeOpening, hole: SvgNode, ink: string, wallFill: string, glassFill: string): SvgNode => {
    const w = opening.window!
    const frameFill = newWork(opening.id) ?? look.colors.paper
    return el('g', { 'data-part': 'facade-window', 'data-id': opening.id, 'data-kind': w.kind }, [
      ...(w.head === null ? [] : [box('facade-window-head', w.head, wallFill, ink)]),
      hole,
      ...w.lights.map((light) => box('facade-window-light', light, glassFill, ink)),
      ...w.members.map((member) => box('facade-window-frame', member, frameFill, ink)),
      ...(w.sill === null ? [] : [box('facade-window-sill', w.sill, frameFill, ink)])
    ])
  }

  // SHT-47: the structural grid's lines, under the faces.
  nodes.push(...gridMarkNodes(facade.gridMarks, frame.min.y, extent.top, metresPerPixel, look, paperScale))

  // SHT-50: lines greyed and a wash by depth, and each face's shadows drawn with it.
  const shade = shadowsByFace(facade, shadows)

  // CMD-87: a blocked-up opening is the wall it is filled in to, with a dashed outline where it
  // was; one filled set back in its reveal shows the reveal's inner edge, dashed too.
  const blockedDash = lines.dash('demolished').map(lengthText).join(' ')
  const blockedParts = (opening: FacadeOpening, ink: string, wallFill: string): SvgNode[] => {
    const dashed = { stroke: ink, 'stroke-width': width('elevationOpening'), 'stroke-dasharray': blockedDash }
    const rect = (r: FacadeRect, fill: string, part: string): SvgNode =>
      el('rect', { 'data-part': part, 'data-id': opening.id, 'data-type': opening.type, 'data-blocked': opening.blocked, x: lengthText(r.u0), y: lengthText(-r.top), width: lengthText(r.u1 - r.u0), height: lengthText(r.top - r.bottom), fill, ...dashed })
    const parts = [rect(opening, wallFill, 'facade-blocked')]
    if (opening.blocked === 'recessed') {
      const inset = Math.min(opening.reveal / 2, Math.min(opening.u1 - opening.u0, opening.top - opening.bottom) / 4)
      parts.push(rect({ u0: opening.u0 + inset, u1: opening.u1 - inset, bottom: opening.bottom + inset, top: opening.top - inset }, 'none', 'facade-blocked-reveal'))
    }
    return parts
  }

  const faces = facade.faces.map((face, i) => {
    const ink = depthInk(look, face.depth)
    // SHT-45: a face tinted by the use of the room behind its wall, when asked.
    // SHT-35: a wall face of a material in its tone and with its pattern (`facadeMaterials.ts`).
    const wallFill = newWork(face.wall) ?? (face.wall === null ? undefined : tints?.get(face.wall)) ?? (face.curtain === undefined ? materials?.tone(i) ?? depthFill(look, look.colors.room, face.depth) : glass)
    // VEW-49: a doorless opening is a void: a hole in the face's path, the wall's edges stepping
    // back to an inner edge (its reveals), and what stands behind it seen through it.
    const voids = face.openings.filter((o) => o.type === 'opening' && o.blocked === undefined && o.u0 >= face.u0 && o.u1 <= face.u1 && o.bottom >= face.bottom && o.top <= face.top)
    const holes = voids.map((o) => `M${lengthText(o.u0)},${lengthText(-o.bottom)}L${lengthText(o.u1)},${lengthText(-o.bottom)}L${lengthText(o.u1)},${lengthText(-o.top)}L${lengthText(o.u0)},${lengthText(-o.top)}Z`)
    const openings = face.openings.flatMap((opening) => {
      if (opening.blocked !== undefined) return blockedParts(opening, ink, wallFill)
      const isVoid = voids.includes(opening)
      const rect = el('rect', {
        'data-part': 'facade-opening',
        'data-id': opening.id,
        'data-type': opening.type,
        x: lengthText(opening.u0),
        y: lengthText(-opening.top),
        width: lengthText(opening.u1 - opening.u0),
        height: lengthText(opening.top - opening.bottom),
        fill: isVoid ? 'none' : opening.type === 'window' ? look.colors.window : newWork(opening.id) ?? look.colors.paper,
        stroke: ink,
        'stroke-width': width('elevationOpening')
      })
      // WRT-109: a window whose top follows the roof is drawn as its shape.
      if (opening.outline !== undefined) {
        return [el('path', { 'data-part': 'facade-opening', 'data-id': opening.id, 'data-type': opening.type, d: `M${opening.outline.map(([u, z]) => `${lengthText(u)},${lengthText(-z)}`).join('L')}Z`, fill: look.colors.window, stroke: ink, 'stroke-width': width('elevationOpening') })]
      }
      if (opening.window !== undefined) return [windowParts(opening, rect, ink, wallFill, depthFill(look, glass, face.depth))]
      if (!isVoid) return [rect]
      const w = opening.u1 - opening.u0
      const h = opening.top - opening.bottom
      const inset = Math.min(opening.reveal, Math.min(w, h) / 4)
      const [a, b, c, d] = [opening.u0 + inset, opening.u1 - inset, -(opening.top - inset), -(opening.bottom + inset)]
      const line = (x1: number, y1: number, x2: number, y2: number) => el('line', { 'data-part': 'facade-reveal', x1: lengthText(x1), y1: lengthText(y1), x2: lengthText(x2), y2: lengthText(y2), stroke: ink, 'stroke-width': width('elevationOpening') })
      return [
        rect,
        el('rect', { 'data-part': 'facade-reveal', x: lengthText(a), y: lengthText(c), width: lengthText(b - a), height: lengthText(d - c), fill: 'none', stroke: ink, 'stroke-width': width('elevationOpening') }),
        line(opening.u0, -opening.top, a, c),
        line(opening.u1, -opening.top, b, c),
        line(opening.u0, -opening.bottom, a, d),
        line(opening.u1, -opening.bottom, b, d)
      ]
    })
    return el(
      'g',
      {
        'data-part': 'facade-face',
        'data-kind': face.kind,
        'data-floor': face.floor,
        ...(face.wall === null ? {} : { 'data-wall': face.wall }),
        ...(face.column === undefined ? {} : { 'data-column': face.column }),
        ...(face.item === undefined ? {} : { 'data-item': face.item }),
        ...(face.part === undefined ? {} : { 'data-facade-part': face.part, 'data-facade-kind': face.partKind ?? '' }),
        ...(face.edge === null ? {} : { 'data-edge': face.edge }),
        'data-tier': face.tier
      },
      [
        el('path', {
          d: `M${face.outline.map(([u, z]) => `${lengthText(u)},${lengthText(-z)}`).join('L')}Z${holes.join('')}`,
          ...(holes.length === 0 ? {} : { 'fill-rule': 'evenodd' }),
          fill: wallFill,
          stroke: ink,
          'stroke-width': width(TIER_PARTS[face.tier]!),
          'stroke-linejoin': 'miter'
        }),
        ...(materials?.marks(i, ink) ?? []),
        ...roofParts(face, ink),
        ...curtainWallNodes(face, ink, width('elevationOpening')),
        ...openings,
        ...(asked.openingMarks === false ? [] : face.openings.flatMap((opening) => openingMarkNodes(opening, ink, width('elevationOpening'), lines.dash('above')))),
        ...shadowNodes(shade.get(i) ?? [])
      ],
      `face-${i}`
    )
  })
  nodes.push(el('g', { 'data-part': 'facade-faces' }, faces))
  // SHT-80: each door's and window's tag under it, once, over every face.
  if (asked.openingTags !== undefined && asked.openingTags.size > 0) {
    const tagged = new Map(facade.faces.flatMap((face) => face.openings).map((opening) => [opening.id, opening] as const))
    nodes.push(el('g', { 'data-part': 'facade-opening-tags' }, [...tagged.values()].flatMap((opening) => openingTagNodes(opening, asked.openingTags?.get(opening.id), metresPerPixel, look, width('elevationOpening')))))
  }
  // SHT-59: each party wall a line up the facade and through the roof, so a terrace's houses
  // read apart; under the ground the paper covers it.
  if ((facade.partyWalls ?? []).length > 0) {
    const party = (facade.partyWalls ?? []).map((line) =>
      el('line', {
        'data-part': 'facade-party-wall',
        'data-walls': line.walls.join(' '),
        x1: lengthText(line.u),
        y1: lengthText(-line.bottom),
        x2: lengthText(line.u),
        y2: lengthText(-line.top),
        stroke: look.ink,
        'stroke-width': width('elevationNear')
      })
    )
    nodes.push(el('g', { 'data-part': 'facade-party-walls' }, party))
  }
  // SHT-60: the guards on the floors' outside edges, over the faces: seen through, hiding nothing.
  if (facade.guards.length > 0) {
    const rects = facade.guards.map((g) => ({ id: g.id, kind: g.kind, stated: g.stated, cut: false, x0: g.u0, x1: g.u1, bottom: g.bottom, top: g.top }))
    const drawn = guardNodes('facade-guard', rects, { ink: look.ink, paper: look.colors.paper, cutFill: look.colors.room, width: width('elevationOpening'), text: lengthText })
    // SHT-37: a glass guard drawn as its balustrade: faint glass over what stands behind, its base, posts and handrail.
    const shown = facade.guards.map((g, i) =>
      g.balustrade === undefined
        ? drawn[i]!
        : el('g', { 'data-part': 'facade-guard', 'data-id': g.id, 'data-kind': g.kind, 'data-stated': String(g.stated), 'data-cut': 'false' }, [balustradeParts(g.balustrade, glass, look.colors.paper, look.ink, width('elevationOpening'))], `facade-guard-${i}`)
    )
    nodes.push(el('g', { 'data-part': 'facade-guards' }, shown))
  }

  // Under the ground nothing is seen: the paper covers it, under the ground line. CNT-49: on a
  // slope the line, and the paper under it, follow the ground along the face.
  const span = Math.max(extent.u1 - extent.u0, 1)
  const run = asked.groundRun ?? Math.max(span * GROUND_RUN, GROUND_RUN_LEAST)
  const [left, right] = [frame.min.x - frame.width, frame.min.x + frame.width * 2]
  // VEW-86: on a profile, through each of its points.
  const below = facadeGroundLine(facade, left, right)
  const deep = Math.min(...below.map(([, z]) => z)) - frame.height * 2
  nodes.push(
    facade.ground.fall === undefined && facade.ground.profile === undefined
      ? el('rect', {
          'data-part': 'facade-below-ground',
          x: lengthText(left),
          y: lengthText(-facade.ground.level),
          width: lengthText(frame.width * 3),
          height: lengthText(frame.height * 2),
          fill: look.colors.paper
        })
      : el('path', {
          'data-part': 'facade-below-ground',
          d: `M${below.map(([u, z]) => `${lengthText(u)},${lengthText(-z)}`).join('L')}L${lengthText(right)},${lengthText(-deep)}L${lengthText(left)},${lengthText(-deep)}Z`,
          fill: look.colors.paper
        })
  )

  // SHT-49: the storeys and light wells under the ground, and the ramps that go down, dashed over the paper.
  if (facade.below !== undefined) {
    const dash = `${lengthText(BELOW_DASH_PX * metresPerPixel)} ${lengthText(BELOW_GAP_PX * metresPerPixel)}`
    const ring = (r: readonly (readonly [number, number])[]): string => `M${r.map(([u, z]) => `${lengthText(u)},${lengthText(-z)}`).join('L')}Z`
    const parts = facade.below.faces.map((face) =>
      el('path', { 'data-part': 'facade-underground', 'data-kind': face.kind, 'data-floor': face.floor, ...(face.wall === null ? {} : { 'data-wall': face.wall }), d: face.rings.map(ring).join(''), fill: 'none', stroke: look.ink, 'stroke-width': width(TIER_PARTS[face.tier]!), 'stroke-dasharray': dash, 'stroke-linejoin': 'miter' })
    )
    const ramps = facade.below.ramps.map((r) =>
      el('line', { 'data-part': 'facade-underground-ramp', 'data-id': r.id, x1: lengthText(r.from[0]), y1: lengthText(-r.from[1]), x2: lengthText(r.to[0]), y2: lengthText(-r.to[1]), stroke: look.ink, 'stroke-width': width('elevationNear'), 'stroke-dasharray': dash })
    )
    nodes.push(el('g', { 'data-part': 'facade-underground-parts' }, [...parts, ...ramps]))
  }

  if (facade.outline.length > 0) {
    const d = facade.outline.map((ring) => `M${ring.map(([u, z]) => `${lengthText(u)},${lengthText(-z)}`).join('L')}Z`).join('')
    nodes.push(el('path', { 'data-part': 'facade-outline', d, fill: 'none', stroke: look.ink, 'stroke-width': width('elevationOutline'), 'stroke-linejoin': 'miter' }))
  }

  nodes.push(
    facade.ground.profile === undefined
      ? el('line', {
          'data-part': 'facade-ground',
          x1: lengthText(extent.u0 - run),
          y1: lengthText(-facadeGroundAt(facade, extent.u0 - run)),
          x2: lengthText(extent.u1 + run),
          y2: lengthText(-facadeGroundAt(facade, extent.u1 + run)),
          stroke: look.ink,
          'stroke-width': width('elevationGround')
        })
      : // VEW-86: through spot levels, the ground's profile, a point at each bend.
        el('path', {
          'data-part': 'facade-ground',
          d: `M${facadeGroundLine(facade, extent.u0 - run, extent.u1 + run).map(([u, z]) => `${lengthText(u)},${lengthText(-z)}`).join('L')}`,
          fill: 'none',
          stroke: look.ink,
          'stroke-width': width('elevationGround'),
          'stroke-linejoin': 'miter'
        })
  )

  // VEW-84: the ground, each floor, the eaves and ridge or a roof's top and each parapet's top,
  // beside the building on the side each stands, on a datum line back to it, staggered.
  const building = { from: extent.u0, to: extent.u1 }
  // ARE-91: the site's named datums, a dashed line across the facade at each.
  if ((facade.datums ?? []).length > 0) nodes.push(el('g', { 'data-part': 'facade-datums' }, datumLineNodes(facade, extent.u0 - run, extent.u1 + run, metresPerPixel, look, lines.width('elevationLevel'))))
  const sides = facadeSides(facade, words, units, asked.levelSides)
  nodes.push(el('g', { 'data-part': 'facade-levels' }, levelMarksBeside(sides, building, metresPerPixel, look, lines.width('elevationLevel'))))
  // ARE-100: the person's height limit over the faces of the floors it is for.
  if (limits !== undefined && limits.length > 0) {
    const spanOf = (floors: readonly string[]): { from: number; to: number } | null => {
      const own = new Set(floors)
      const faces = facade.faces.filter((f) => own.has(f.floor))
      return faces.length === 0 ? null : { from: Math.min(...faces.map((f) => f.u0)), to: Math.max(...faces.map((f) => f.u1)) }
    }
    nodes.push(el('g', { 'data-part': 'facade-height-limits' }, limitLineNodes(limits, spanOf, building, metresPerPixel, look, lines.width('elevationLevel'))))
  }
  // SHT-33: the dimension chains, past the level marks on the left and under the ground line, the caption under them.
  if (chains.length > 0) nodes.push(facadeChainGroup(chains, levelMarksWidth(sides.left), metresPerPixel, look, paperScale, units))
  if (asked.caption !== false) nodes.push(textNode(look, extent.u0 - run, -Math.min(facadeGroundAt(facade, extent.u0 - run), facade.ground.level) + metresPerPixel * (18 + captionDrop(chains)), metresPerPixel, facadeCaption(facade, words), 'facade-caption'))
  return nodes
}

/** VEW-84: a facade's level marks: their words and parts, each with where its part stands across the facade. */
function facadeMarkInputs(facade: Facade, words: DrawingWords, units: Display): LevelMarkInput[] {
  const names = new Map(facade.levels.map((l) => [l.floor, l.name]))
  const marks: LevelMarkInput[] = facade.marks.map((mark) => {
    // On a slope the ground is marked where it meets the building on the right, the side it is marked on.
    const level = mark.kind === 'ground' && (facade.ground.fall !== undefined || facade.ground.profile !== undefined) ? facadeGroundAt(facade, mark.u1) : mark.level
    const text = levelText(level, units)
    const said = mark.kind === 'floor' ? `${text} ${mark.name ?? names.get(mark.floor ?? '') ?? mark.floor}` : drawingText(words, MARK_WORDS[mark.kind], { level: text })
    const at = mark.kind === 'ground' ? {} : { from: mark.u0, to: mark.u1 }
    return { level, words: said, part: MARK_PARTS[mark.kind], prefer: 'right' as const, ...at, attrs: mark.floor === null ? {} : { 'data-floor': mark.floor } }
  })
  // ARE-91: the site's named datums, marked on the left.
  return [...marks, ...datumMarkInputs(facade, units)]
}

/** VEW-84: the words of each kind of mark but a floor's, which is its level and its name. */
const MARK_WORDS: Readonly<Record<Exclude<FacadeMarkKind, 'floor'>, MessageKey>> = {
  ground: 'drawing.section.ground',
  eaves: 'drawing.section.eaves',
  ridge: 'drawing.section.ridge',
  roof: 'drawing.section.roof',
  parapet: 'drawing.section.parapet'
}
const MARK_PARTS: Readonly<Record<FacadeMarkKind, string>> = {
  ground: 'facade-ground-level',
  floor: 'facade-level',
  eaves: 'facade-eaves-level',
  ridge: 'facade-ridge-level',
  roof: 'facade-roof-level',
  parapet: 'facade-parapet-level'
}

/** VEW-84: a facade's level marks on each side of the building. */
function facadeSides(facade: Facade, words: DrawingWords = ENGLISH_WORDS, units: Display = METRES, asked: LevelSidesAsked = 'auto'): { left: LevelMarkInput[]; right: LevelMarkInput[] } {
  if (facade.extent === null) return { left: [], right: [] }
  return levelSidesAs(facadeMarkInputs(facade, words, units), { from: facade.extent.u0, to: facade.extent.u1 }, asked)
}

function pixels(name: string, value: number): number {
  if (!Number.isInteger(value) || value < 1) throw new RangeError(`The picture's ${name} must be a whole number of pixels, at least 1: got ${value}`)
  return value
}

/** Lays out one facade of a plan as a picture. Opening patterns are expanded by the core. */
export function facadePicture(plan: Parameters<typeof planFacade>[0], options: FacadePictureOptions): FacadePicture {
  const expanded = withPatterns(plan)
  const facade = planFacade(expanded, options.side, options.state)
  const look = lookOf(options.look)
  const shown = displayOfPicture(plan, { ...(options.language === undefined ? {} : { language: options.language }), ...(options.display === undefined ? {} : { labels: { display: options.display } }) })
  const words: DrawingWords = wordsOf(shown)
  const units = { ...(shown ?? METRES), decimal: words.decimal }
  const chains = options.dimensions === undefined ? [] : facadeChains(facade, options.dimensions)
  const levels = options.levelSides ?? 'auto'
  const base = facadeFraming(facade, options.limits, undefined, levels)
  const width = pixels('width', options.width ?? DEFAULT_WIDTH)
  const shape = Math.min(Math.max(base.height / base.width, 0.4), 2.5)
  // VEW-92: left to its own shape, a tall facade is framed no taller than a reader keeps its words readable at.
  const own = options.width === undefined ? Math.min(Math.round(width * shape), limit('drawingReadableSide')) : Math.round(width * shape)
  const height = options.height === undefined ? Math.max(1, own) : pixels('height', options.height)
  // SHT-33: the chains take pixels and the frame metres: a few rounds settle how many metres they take.
  let framed = base
  for (let round = 0; chains.length > 0 && round < 4; round++) framed = facadeFraming(facade, options.limits, { chains, metresPerPixel: fitTo(framed, width / height).width / width, words, units }, levels)
  const view = fitTo(framed, width / height)
  if (options.paperScale !== undefined && !(Number.isFinite(options.paperScale) && options.paperScale > 0)) {
    throw new RangeError(`The paper scale is N in 1:N, a number above 0: got ${options.paperScale}`)
  }
  // SHT-45: the faces' tints by the use behind each wall, and the uses drawn.
  const uses = options.colourBy === 'use' ? wallUses(expanded) : null
  const drawnUses = new Set<RoomUse>()
  for (const face of facade.faces) if (face.wall !== null && uses?.get(face.wall) !== undefined) drawnUses.add(uses.get(face.wall)!)
  const tints = uses === null ? undefined : new Map([...uses].map(([wall, use]) => [wall, look.tints.uses[use]] as const))
  const materials = facadeMaterialDrawing(expanded, facade, look, view.width / width, options.paperScale, words)
  const asked: FacadeSceneParts = {
    levelSides: levels,
    seams: standingSeamFloors(expanded),
    ...(options.caption === undefined ? {} : { caption: options.caption }),
    ...(options.groundRun === undefined ? {} : { groundRun: options.groundRun }),
    ...(options.openingMarks === undefined ? {} : { openingMarks: options.openingMarks }),
    ...(options.openingTags === undefined ? {} : { openingTags: options.openingTags }),
  }
  const drawn = facadeScene(facade, look, view.width / width, options.paperScale, words, units, look.lines.unit === 'mm' ? undefined : partPhases(expanded), options.limits, tints, materials, options.shadows ?? options.paperScale !== undefined, chains, asked)
  const nodes = withModelFacade(plan, facade, drawn, options, look, view.width / width)
  const floors = facade.levels.length
  const heading = options.heading === undefined ? null : elevationTitle(plan, facade, words, options.heading.scale)
  const title = heading ?? drawingText(words, floors === 1 ? 'drawing.facade.title.one' : 'drawing.facade.title.many', { facade: said(`drawing.facade.name.${facade.side}`), count: floors })
  const key = keysTogether(stackBands(heading === null || options.heading === undefined ? null : scaleBand(look, heading, view.width / width, options.heading.scale, width, words), materials.band(width)), usesKeyBand(drawnUses, look, words, width))
  // SHT-40: the work of its state marked, and keyed under it.
  const phased = withFacadePhases({ nodes, key, look, metresPerPixel: view.width / width, paperScale: options.paperScale, width, words }, phaseSideOf(expanded, options.state))
  const picture = { width, height, view, look, rooms: 0, undecidedDoors: [], nodes: phased.nodes, key: phased.key, title, facade, chains }
  return words.language === 'en' ? picture : { ...picture, language: words.language }
}

/** The faces' own edges, the kinds of part the model's lines stand for. */
const FACE_EDGES: ReadonlySet<string> = new Set(['facade-opening', 'facade-window-light', 'facade-window-frame', 'facade-reveal'])

/**
 * What the model does not have yet: a window's head and sill and an eaves' gutter. They keep
 * their own drawing, fill and edge, and stand in front of the model's lines: no line of the model
 * is drawn across one, unless a nearer face stands before it.
 */
const OVER_LINES: ReadonlySet<string> = new Set(['facade-window-head', 'facade-window-sill', 'facade-gutter'])

/** A rectangle node's box on the facade, `u` across and `z` up; null for another node. */
function rectBox(node: SvgNode): Box | null {
  if (node.tag !== 'rect') return null
  const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((k) => Number(node.attrs[k]))
  return [x, y, w, h].every(Number.isFinite) ? [x!, -(y! + h!), x! + w!, -y!] : null
}

/** The boxes of the heads, sills and gutters no nearer face stands before. */
function overLines(facade: Facade, nodes: readonly SvgNode[]): Box[] {
  const group = nodes.find((node) => node.attrs['data-part'] === 'facade-faces')
  if (group === undefined) return []
  // Each face's outline box, to tell whether a nearer face, drawn after it, stands before a part.
  const outlines = facade.faces.map((face): Box => {
    const us = face.outline.map(([u]) => u)
    const zs = face.outline.map(([, z]) => z)
    return [Math.min(...us), Math.min(...zs), Math.max(...us), Math.max(...zs)]
  })
  const before = (box: Box, i: number): boolean => outlines.slice(i + 1).some((o) => o[0] < box[2] && box[0] < o[2] && o[1] < box[3] && box[1] < o[3])
  const boxes: Box[] = []
  const walk = (children: readonly SvgChild[], i: number): void => {
    for (const child of children) {
      if (typeof child === 'string') continue
      const box = OVER_LINES.has(String(child.attrs['data-part'])) ? rectBox(child) : null
      if (box !== null && !before(box, i)) boxes.push(box)
      walk(child.children, i)
    }
  }
  group.children.forEach((face, i) => {
    if (typeof face !== 'string') walk(face.children, i)
  })
  return boxes
}

/**
 * The facade's nodes with the model's lines in place of the faces' own edges, and its figures,
 * over the faces and under the paper below the ground; as they were without the model's lines
 * or figures. A head, a sill and a gutter keep their own drawing, and the model's lines stop at
 * them. The figures keep off every word the picture writes: the words are placed first.
 */
function withModelFacade(plan: Parameters<typeof planFacade>[0], facade: Facade, nodes: SvgNode[], options: FacadePictureOptions, look: Look, metresPerPixel: number): SvgNode[] {
  const drawer = modelLinesFor(options.lines, options.state)
  const model = drawer === null || facade.extent === null ? null : modelLines(plan, { kind: 'elevation', side: options.side }, drawer)
  const settings = options.figures
  const figures = settings === undefined || facade.extent === null ? [] : facadeFigures(withPatterns(plan), facade, { figures: settings, scale: options.paperScale ?? paperScaleOf(metresPerPixel), avoid: wordBoxes(nodes) }).figures
  if (model === null && figures.length === 0) return nodes
  const lines = lineMetres(look, metresPerPixel, options.paperScale)
  const at = nodes.findIndex((node) => node.attrs['data-part'] === 'facade-faces')
  const faces = model === null ? nodes : (withoutEdges(nodes, (node, parent) => (parent?.attrs['data-part'] === 'facade-face' && node.attrs['data-part'] === undefined) || FACE_EDGES.has(String(node.attrs['data-part'])) || (String(node.attrs['data-part']).startsWith('facade-roof-') && node.attrs['data-part'] !== 'facade-roof-course' && node.attrs['data-part'] !== 'facade-roof-seam')) as SvgNode[])
  const added: SvgNode[] = []
  if (model !== null) added.push(modelLineNodes(linesOutside(model, overLines(facade, nodes)), 'facade-lines', (part) => lines.width(part), (line) => depthInk(look, line.depth), lines.dash('above')))
  const people = settings === undefined ? null : figureNodes(figures, settings.treatment, look, lines.width('elevationOpening'))
  if (people !== null) added.push(people)
  return [...faces.slice(0, at + 1), ...added, ...faces.slice(at + 1)]
}

/** One facade of a plan as an SVG file, with the label (MSG-3). */
export function facadeToSvg(plan: Parameters<typeof planFacade>[0], options: FacadePictureOptions): string {
  return pictureToSvg(facadePicture(plan, options))
}
