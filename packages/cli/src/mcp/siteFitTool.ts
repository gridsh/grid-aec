/**
 * ARE-131: `grid_fit_on_site`, a pool or an outbuilding test-fitted on the plot: whether it fits
 * and where, its distance to each edge of the boundary and to each building against the person's
 * own figures, and the site plan with it drawn in place and every distance dimensioned. It reads
 * the plan and never writes it: the picture is drawn from a copy (`planWithFit`). The geometry is
 * the core's `siteFit`, the words `quantities/siteFit.ts`.
 */
import { SITE_THING_KINDS, SITE_THING_SHAPES, type FloorPlan, type SiteThingKind } from '@ongrid/floorplan/types/floorplan'
import { siteFit, type SiteFitAsk, type SiteFitLayerName } from '@ongrid/floorplan/geometry'
import { setbackOfWords, siteEdges } from '@ongrid/floorplan/rooms'
import { CanvasMissing } from '../draw/canvas'
import { siteView } from '../draw/views'
import { displayFor } from '../quantities/units'
import { fitDimensions, planWithFit, siteFitAnswer, type SetbacksFrom, type SiteFitWords } from '../quantities/siteFit'
import { pointArg } from './siteTools'
import { objectSchema, PLAN_ARG, readPlan, ToolRefusal, type ArgSpecs, type GridTool } from './toolkit'

/** The longest word for the thing, and the most set-backs one call takes. */
const WHAT_MAX = 60
const SETBACKS_MOST = 200

/** A length argument: metres, or text with its unit ("14ft"). */
const length = (description: string, examples: number[], minimum: number): ArgSpecs[string] => ({ type: 'number', length: true, description, examples, minimum, maximum: 10_000 })

const ARGS: ArgSpecs = {
  plan: PLAN_ARG,
  what: { type: 'string', maxLength: WHAT_MAX, description: 'What is fitted, in the person\'s word: pool, shed, annex, garage, studio. A site thing\'s kind (pool, deck, pergola, bike-store, paving) is kept as that kind; any other word as its own. pool when left out.', examples: ['pool', 'shed'] },
  width: length('Its width, across it. With length; not with thing.', [4.27], 0.1),
  length: length('Its length, along its turn. With width; not with thing.', [8.53], 0.1),
  deck: length('A deck of this width all round it (a pool\'s deck): one more layer, drawn and measured.', [1.22], 0),
  cage: length('A screen cage standing this far out past the deck (past its edge with no deck); 0 stands it on the deck\'s edge.', [0, 0.3], 0),
  at: { type: 'string', maxLength: 60, description: 'Where its middle stands, "x,y" in plan metres or with a unit: measured there. Left out, Grid searches the plot for the place.', examples: ['9,28'] },
  turn: { type: 'number', description: 'Its length\'s way, degrees counter-clockwise from the drawing\'s east (+x). Left out, each turn along and square to an edge of the boundary is tried.', examples: [0, 90], minimum: -360, maximum: 360 },
  setbacks: { type: 'array', items: { maxLength: 60 }, minItems: 0, maxItems: SETBACKS_MOST, description: 'The person\'s set-backs for it, each "<from> <distance>" as grid_set_site writes them ("all 1.5", "street 7.5", "west 3", "edge 3 2"), in place of the plot\'s for this fit only. Left out, the plot\'s; [] for none.', examples: [['all 1.5', 'street 7.5']] },
  from_house: length('The person\'s figure for how far it stands from each building (the house).', [3], 0),
  measure_from: { type: 'string', enum: ['edge', 'deck', 'cage'], description: 'The layer it is measured from: edge (its own edge, a pool\'s water), deck or cage. Its outermost when left out.', examples: ['edge'] },
  thing: { type: 'string', id: true, description: 'A site thing already drawn (a pool, a shed as other): measured where it stands, against the set-backs. Not with width, length, deck, cage, at or turn.', examples: ['pool-1'] },
}

const FIT_OUTPUT = objectSchema({
  fits: { type: 'boolean' },
  how: { type: 'string', enum: ['given', 'searched', 'drawn'] },
  tried: { type: 'number' },
  edges: { type: 'array' },
  buildings: { type: 'array' },
}, ['fits', 'how', 'tried'])

/** The site thing's kind it is kept as: its own when it is an area's, else other. */
function kindOf(what: string): SiteThingKind {
  const word = what.trim().toLowerCase()
  return (SITE_THING_KINDS as readonly string[]).includes(word) && SITE_THING_SHAPES[word as SiteThingKind] === 'area' ? (word as SiteThingKind) : 'other'
}

/** The set-backs asked for this fit, as the site states them, on the plan's boundary. */
function ownSetbacks(plan: FloorPlan, asked: readonly string[]): NonNullable<NonNullable<FloorPlan['site']>['setbacks']> {
  const points = plan.site?.boundary
  if (points === undefined) return []
  try {
    const read = asked.map((text) => setbackOfWords(text.trim().toLowerCase().split(/\s+/).filter((w) => w !== '')))
    return siteEdges(points, [], read).setbacks
  } catch (error) {
    if (error instanceof Error && /^rooms\//.test(String((error as { code?: unknown }).code))) throw new ToolRefusal(`setbacks: ${error.message.replace(/^line \d+: /, '')}`)
    throw error
  }
}

export const fitOnSiteTool: GridTool = {
  name: 'grid_fit_on_site',
  title: 'Test-fit a pool, a shed or an annex on the plot',
  hint: 'read',
  description:
    'Use this when the person asks whether a pool, a shed, an annex, a garage or any outbuilding fits on the plot, or where it would go: "does a 14 x 28 ft pool fit on this 60 x 110 lot", "can we fit a pool with a 4 ft deck and a screen cage behind the house", "is the shed far enough from the fence". '
    + 'Give its size (width, length), any deck all round it and screen cage past that, and the person\'s set-backs for it (setbacks, else the plot\'s) and distance from the house (from_house). Grid searches the plot for the place, every turn along and square to its edges, keeping the one farthest from the street that meets every figure, or measures it at at and turn; or, with thing, measures a site thing already drawn where it stands. '
    + 'It answers whether it fits and where (its middle and turn), the distance from it to each edge of the boundary and to each building, each against the person\'s figure, met or short by how much, what it stands over, and the outline to keep it with grid_change_site; and the site plan with it drawn in place and each distance dimensioned. When nothing fits, the place it comes nearest and what it falls short of. '
    + 'Every figure is the person\'s own, never a code\'s: Grid never says a thing is allowed. It never changes the plan. Do not use for a room or a fixture inside the building (grid_measure what=fit), or for the building\'s own distances to the boundary (grid_measure what=site). Lengths are metres, or text with their unit; angles are degrees.',
  args: ARGS,
  outputSchema: FIT_OUTPUT,
  async run(args, context) {
    const { loaded } = readPlan(context, args['plan'])
    const stated = loaded.plan
    const thingId = args['thing'] as string | undefined
    const sized = ['width', 'length', 'deck', 'cage', 'at', 'turn'].filter((key) => args[key] !== undefined)
    if (thingId !== undefined && sized.length > 0) throw new ToolRefusal(`thing measures a site thing where it stands: give it alone, not with ${sized.join(', ')}.`)
    const thing = thingId === undefined ? undefined : (stated.site?.things ?? []).find((t) => t.id === thingId)
    if (thingId !== undefined && thing === undefined) throw new ToolRefusal(`The site holds no thing ${JSON.stringify(thingId)}. Its things: ${(stated.site?.things ?? []).map((t) => t.id).join(', ') || 'none'}.`)
    if (thing !== undefined && (thing.points === undefined || thing.points.length < 3)) throw new ToolRefusal(`${JSON.stringify(thing.id)} is a ${thing.kind} drawn as a line or a point, not an area: only an area is fitted.`)
    if (thing === undefined && (args['width'] === undefined || args['length'] === undefined)) throw new ToolRefusal('Give width and length, its size, or thing, the id of a site thing already drawn.')
    if (stated.site?.boundary === undefined) throw new ToolRefusal('A thing is fitted on the plot, and the site states no boundary: set it with grid_set_site (boundary, or plot_width and plot_depth) first.')
    const asked = args['setbacks'] as string[] | undefined
    const setbacksFrom: SetbacksFrom = asked !== undefined ? (asked.length === 0 ? 'none' : 'own') : (stated.site.setbacks ?? []).length === 0 ? 'none' : 'plot'
    const plan: FloorPlan = asked === undefined ? stated : { ...stated, site: { ...stated.site, setbacks: ownSetbacks(stated, asked) } }
    const what = thing !== undefined ? (thing.label ?? thing.kind) : ((args['what'] as string | undefined)?.trim() || 'pool')
    const ask: SiteFitAsk = thing !== undefined
      ? { outline: thing.points!.map(([x, y]) => ({ x, y })), own: thing.id }
      : {
          width: args['width'] as number,
          length: args['length'] as number,
          ...(args['deck'] === undefined ? {} : { deck: args['deck'] as number }),
          ...(args['cage'] === undefined ? {} : { cage: args['cage'] as number }),
          ...(args['at'] === undefined ? {} : { at: (([x, y]) => ({ x, y }))(pointArg('at', args['at'] as string)) }),
          ...(args['turn'] === undefined ? {} : { turn: args['turn'] as number }),
        }
    const fit = siteFit(plan, {
      ...ask,
      ...(args['from_house'] === undefined ? {} : { fromHouse: args['from_house'] as number }),
      ...(args['measure_from'] === undefined ? {} : { measureFrom: args['measure_from'] as SiteFitLayerName }),
    })
    if (fit.problem === 'unsound') throw new ToolRefusal('The site\'s boundary crosses itself or encloses no ground, so nothing is fitted on it: set it again with grid_set_site.')
    const words: SiteFitWords = { what, kind: thing?.kind ?? kindOf(what), ...(thing === undefined ? {} : { drawn: thing.id }), setbacks: setbacksFrom }
    const display = displayFor(undefined, undefined, plan)
    const answer = siteFitAnswer(fit, words, display)
    const data = answer.data
    if (fit.place === null) return { text: answer.lines.join('\n'), data }
    try {
      const view = await siteView(planWithFit(plan, fit, words, display), { look: 'working', display, dimensions: fitDimensions(fit) })
      return { text: [...answer.lines, 'The picture is the site plan with it drawn where it stands (the plan itself is not changed), each distance to an edge and a building dimensioned (but a tape that runs through a building), and the set-backs it was measured against dashed.'].join('\n'), data, image: { data: view.png, mimeType: 'image/png' } }
    } catch (error) {
      if (error instanceof CanvasMissing) return { text: [...answer.lines, error.message].join('\n'), data }
      throw error
    }
  },
}
