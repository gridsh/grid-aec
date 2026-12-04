/**
 * VEW-121: what an IFC file is written as, apart from what it holds: its schema, its units and its
 * presentation layers.
 *
 * - The schema: IFC2X3 (the Coordination View, Grid's default) or IFC4. The exporter writes every
 *   entity as IFC2X3 has it; `adaptEntity` gives an entity IFC4's attributes when the file is IFC4:
 *   the attributes IFC4 adds at the end of an entity (a wall's, a door's predefined type, a
 *   material's description), and a door or window style as IFC4's door or window type. IFC4's
 *   Reference View has no boolean voids, so the header names the Design Transfer View, which keeps
 *   the openings voiding their walls as IFC2X3's file has them.
 * - The units: the plan's display length (`ifcUnitsOf`), as the DXF takes it (CMD-70). The plan
 *   holds metres; `adaptEntity` multiplies every length, area and volume the exporter writes into
 *   the file's units, by `IFC_MEASURES`, the table of which attribute of which entity is one. Every
 *   entity the exporter writes is in that table or in `IFC_NO_MEASURES`: a test fails on one in
 *   neither, so a new entity cannot be left in metres in a file in millimetres.
 * - The layers: each element's shapes on an `IfcPresentationLayerAssignment` named as the DXF's
 *   layer for its category (`presentationLayers`), from the same profile (HND-1). An element whose
 *   kind has no DXF category (a slab, a roof, a stair) is on none.
 *
 * Pure: strings and numbers in, strings out. Left at IFC2X3 in metres with no layers, nothing here
 * changes the file.
 */

import { FILE_UNITS, type Display } from '../../types/units'
import type { Phase } from '../../types/floorplan'
import { DXF_CATEGORIES, type DxfCategory, type DxfPen } from './dxfProfile'

/** The schemas an IFC may be written in. */
export const IFC_SCHEMAS = ['IFC2X3', 'IFC4'] as const
export type IfcSchema = (typeof IFC_SCHEMAS)[number]

/** The length units an IFC may be written in: feet for a plan shown in feet and inches. */
export const IFC_LENGTH_UNITS = ['m', 'cm', 'mm', 'ft'] as const
export type IfcLengthUnit = (typeof IFC_LENGTH_UNITS)[number]

/** The file's units: its length, and its area (volumes follow the area: cubic feet with square feet). */
export interface IfcUnits {
  readonly length: IfcLengthUnit
  readonly area: 'm2' | 'ft2'
}

/** Metres, square metres and cubic metres: the file before VEW-121, and the plan's own. */
export const IFC_METRES: IfcUnits = { length: 'm', area: 'm2' }

/**
 * The file's units from the plan's display: its length unit when IFC has one (feet for feet and
 * inches), else metres (shaku and ken); square feet when it shows square feet, else square metres.
 */
export function ifcUnitsOf(display: Pick<Display, 'length' | 'area'>): IfcUnits {
  const length: IfcLengthUnit = display.length === 'ft-in' ? 'ft' : display.length === 'cm' || display.length === 'mm' ? display.length : 'm'
  return { length, area: display.area === 'ft2' ? 'ft2' : 'm2' }
}

/** How a file is written: its schema and its units. */
export interface IfcForm {
  readonly schema: IfcSchema
  readonly units: IfcUnits
}

export const IFC_PLAIN_FORM: IfcForm = { schema: 'IFC2X3', units: IFC_METRES }

const FOOT = FILE_UNITS['ft']!.metres

/** The file's units per metre, square metre and cubic metre. */
function factors(units: IfcUnits): { length: number; area: number; volume: number } {
  const length = units.length === 'ft' ? 1 / FOOT : units.length === 'mm' ? 1000 : units.length === 'cm' ? 100 : 1
  const side = units.area === 'ft2' ? 1 / FOOT : 1
  return { length, area: side ** 2, volume: side ** 3 }
}

/** A STEP real as the exporter writes one (`ifc.ts`): with a point, ten decimals at most, no `-0`. */
function stepReal(value: number): string {
  if (!Number.isFinite(value)) return '0.'
  const trimmed = value.toFixed(10).replace(/0+$/, '')
  return trimmed === '-0.' ? '0.' : trimmed
}

type Add = (type: string, ...attributes: readonly string[]) => number

/**
 * The unit assignment: an SI unit, with its prefix, for metres, centimetres and millimetres; a
 * foot, a square foot and a cubic foot as units converted from the SI ones. In metres it is the
 * file's assignment before VEW-121, entity for entity.
 */
export function writeIfcUnits(add: Add, units: IfcUnits): number {
  const si = (type: string, name: string, prefix: string | null = null): number => add('IFCSIUNIT', '*', `.${type}.`, prefix === null ? '$' : `.${prefix}.`, `.${name}.`)
  const foot = (power: number, type: string, name: string, measure: string, base: number): number => {
    const exponents = add('IFCDIMENSIONALEXPONENTS', String(power), '0', '0', '0', '0', '0', '0')
    const factor = add('IFCMEASUREWITHUNIT', `${measure}(${stepReal(FOOT ** power)})`, `#${base}`)
    return add('IFCCONVERSIONBASEDUNIT', `#${exponents}`, `.${type}.`, `'${name}'`, `#${factor}`)
  }
  const prefix = units.length === 'mm' ? 'MILLI' : units.length === 'cm' ? 'CENTI' : null
  const metre = si('LENGTHUNIT', 'METRE', units.length === 'ft' ? null : prefix)
  const length = units.length === 'ft' ? foot(1, 'LENGTHUNIT', 'FOOT', 'IFCLENGTHMEASURE', metre) : metre
  const squareMetre = si('AREAUNIT', 'SQUARE_METRE')
  const cubicMetre = si('VOLUMEUNIT', 'CUBIC_METRE')
  const area = units.area === 'ft2' ? foot(2, 'AREAUNIT', 'SQUARE FOOT', 'IFCAREAMEASURE', squareMetre) : squareMetre
  const volume = units.area === 'ft2' ? foot(3, 'VOLUMEUNIT', 'CUBIC FOOT', 'IFCVOLUMEMEASURE', cubicMetre) : cubicMetre
  const angle = si('PLANEANGLEUNIT', 'RADIAN')
  return add('IFCUNITASSIGNMENT', `(${[length, area, volume, angle].map((id) => `#${id}`).join(',')})`)
}

/** The view definition the header names for a schema. */
export function ifcViewDefinition(schema: IfcSchema): string {
  return schema === 'IFC4' ? 'ViewDefinition [DesignTransferView_V1.0]' : 'ViewDefinition [CoordinationView_V2.0]'
}

/**
 * What an attribute measures: one length, a list of lengths (a point), an area, a volume, or a
 * property's typed value (`IFCLENGTHMEASURE(2.4)`), by its type.
 */
type Measure = 'length' | 'lengths' | 'area' | 'volume' | 'value'

/**
 * VEW-121: every attribute the exporter writes in metres, square metres or cubic metres, by entity
 * and attribute (counted from 0, as IFC2X3 has the entity).
 */
export const IFC_MEASURES: Readonly<Record<string, Readonly<Record<number, Measure>>>> = {
  IFCCARTESIANPOINT: { 0: 'lengths' },
  IFCEXTRUDEDAREASOLID: { 3: 'length' },
  IFCRECTANGLEPROFILEDEF: { 3: 'length', 4: 'length' },
  IFCCIRCLEPROFILEDEF: { 3: 'length' },
  IFCCIRCLE: { 1: 'length' },
  // Its precision.
  IFCGEOMETRICREPRESENTATIONCONTEXT: { 3: 'length' },
  // RefElevation; ElevationOfRefHeight and ElevationOfTerrain; Elevation; ElevationWithFlooring.
  IFCSITE: { 11: 'length' },
  IFCBUILDING: { 9: 'length', 10: 'length' },
  IFCBUILDINGSTOREY: { 9: 'length' },
  IFCSPACE: { 10: 'length' },
  // OverallHeight and OverallWidth.
  IFCDOOR: { 8: 'length', 9: 'length' },
  IFCWINDOW: { 8: 'length', 9: 'length' },
  // RiserHeight and TreadLength.
  IFCSTAIRFLIGHT: { 10: 'length', 11: 'length' },
  IFCMATERIALLAYER: { 1: 'length' },
  IFCMATERIALLAYERSETUSAGE: { 3: 'length' },
  IFCQUANTITYLENGTH: { 3: 'length' },
  IFCQUANTITYAREA: { 3: 'area' },
  IFCQUANTITYVOLUME: { 3: 'volume' },
  IFCPROPERTYSINGLEVALUE: { 2: 'value' },
}

/** VEW-121: every entity the exporter writes that holds no length, area or volume. */
export const IFC_NO_MEASURES: readonly string[] = [
  'IFCPERSON', 'IFCORGANIZATION', 'IFCPERSONANDORGANIZATION', 'IFCAPPLICATION', 'IFCOWNERHISTORY',
  'IFCSIUNIT', 'IFCDIMENSIONALEXPONENTS', 'IFCMEASUREWITHUNIT', 'IFCCONVERSIONBASEDUNIT', 'IFCUNITASSIGNMENT',
  'IFCDIRECTION', 'IFCAXIS2PLACEMENT2D', 'IFCAXIS2PLACEMENT3D', 'IFCLOCALPLACEMENT', 'IFCPOLYLINE', 'IFCTRIMMEDCURVE',
  'IFCPLANE', 'IFCHALFSPACESOLID', 'IFCBOOLEANCLIPPINGRESULT', 'IFCARBITRARYCLOSEDPROFILEDEF', 'IFCARBITRARYPROFILEDEFWITHVOIDS',
  'IFCGEOMETRICCURVESET', 'IFCGEOMETRICREPRESENTATIONSUBCONTEXT', 'IFCSHAPEREPRESENTATION', 'IFCPRODUCTDEFINITIONSHAPE',
  'IFCCOLOURRGB', 'IFCSURFACESTYLERENDERING', 'IFCSURFACESTYLE', 'IFCPRESENTATIONSTYLEASSIGNMENT', 'IFCSTYLEDITEM',
  'IFCPRESENTATIONLAYERASSIGNMENT',
  'IFCPROJECT', 'IFCWALL', 'IFCWALLSTANDARDCASE', 'IFCSLAB', 'IFCOPENINGELEMENT', 'IFCROOF', 'IFCCOVERING', 'IFCSTAIR',
  'IFCRAMP', 'IFCRAMPFLIGHT',
  'IFCCOLUMN', 'IFCFURNISHINGELEMENT', 'IFCFLOWTERMINAL', 'IFCBUILDINGELEMENTPROXY', 'IFCELEMENTASSEMBLY', 'IFCZONE',
  'IFCWALLTYPE', 'IFCDOORSTYLE', 'IFCWINDOWSTYLE', 'IFCDOORTYPE', 'IFCWINDOWTYPE', 'IFCSANITARYTERMINALTYPE', 'IFCSPACEHEATERTYPE',
  'IFCLIGHTFIXTURETYPE',
  'IFCMATERIAL', 'IFCMATERIALLAYERSET', 'IFCPROPERTYSET', 'IFCELEMENTQUANTITY', 'IFCQUANTITYCOUNT',
  'IFCPROPERTYENUMERATION', 'IFCPROPERTYENUMERATEDVALUE',
  'IFCRELAGGREGATES', 'IFCRELCONTAINEDINSPATIALSTRUCTURE', 'IFCRELDEFINESBYPROPERTIES', 'IFCRELDEFINESBYTYPE',
  'IFCRELASSOCIATESMATERIAL', 'IFCRELVOIDSELEMENT', 'IFCRELFILLSELEMENT', 'IFCRELCOVERSSPACES', 'IFCRELASSIGNSTOGROUP',
]

/** A property's typed value that is a measure, and the measure it is. */
const TYPED_MEASURE = /^(IFC(?:POSITIVE)?LENGTHMEASURE|IFCAREAMEASURE|IFCVOLUMEMEASURE)\(([^()]*)\)$/

function scaled(attribute: string, measure: Measure, by: { length: number; area: number; volume: number }): string {
  const times = (text: string, factor: number): string => {
    const value = Number(text)
    return text === '$' || text === '*' || !Number.isFinite(value) ? text : stepReal(value * factor)
  }
  if (measure === 'lengths') {
    const inner = /^\((.*)\)$/.exec(attribute)
    return inner === null ? attribute : `(${inner[1]!.split(',').map((one) => times(one, by.length)).join(',')})`
  }
  if (measure === 'value') {
    const typed = TYPED_MEASURE.exec(attribute)
    if (typed === null) return attribute
    const factor = typed[1] === 'IFCAREAMEASURE' ? by.area : typed[1] === 'IFCVOLUMEMEASURE' ? by.volume : by.length
    return `${typed[1]}(${times(typed[2]!, factor)})`
  }
  return times(attribute, by[measure])
}

/** The attributes IFC4 adds at the end of an entity the exporter writes, each left unstated. */
const IFC4_ADDED: Readonly<Record<string, number>> = {
  // PredefinedType.
  IFCWALL: 1,
  IFCWALLSTANDARDCASE: 1,
  IFCOPENINGELEMENT: 1,
  IFCCOLUMN: 1,
  IFCSTAIRFLIGHT: 1,
  IFCRAMPFLIGHT: 1,
  // PredefinedType, then the operation or the partitioning and its own words.
  IFCDOOR: 3,
  IFCWINDOW: 3,
  // LongName.
  IFCZONE: 1,
  // Description and Category; Name, Description, Category and Priority; Description; ReferenceExtent.
  IFCMATERIAL: 2,
  IFCMATERIALLAYER: 4,
  IFCMATERIALLAYERSET: 1,
  IFCMATERIALLAYERSETUSAGE: 1,
  // Formula.
  IFCQUANTITYLENGTH: 1,
  IFCQUANTITYAREA: 1,
  IFCQUANTITYVOLUME: 1,
  IFCQUANTITYCOUNT: 1,
}

/**
 * An entity as IFC4 has it. A door style (…, Tag, OperationType, ConstructionType,
 * ParameterTakesPrecedence, Sizeable) is a door type (…, Tag, ElementType, PredefinedType,
 * OperationType, ParameterTakesPrecedence, UserDefinedOperationType); a window style (…, Tag,
 * ConstructionType, OperationType, …) a window type (…, Tag, ElementType, PredefinedType,
 * PartitioningType, ParameterTakesPrecedence, UserDefinedPartitioningType). IFC4 names each
 * operation IFC2X3 does, by the same word.
 */
function asIfc4(type: string, attributes: readonly string[]): readonly [string, readonly string[]] {
  const head = attributes.slice(0, 8)
  if (type === 'IFCDOORSTYLE') return ['IFCDOORTYPE', [...head, '$', '.DOOR.', attributes[8] ?? '$', attributes[10] ?? '$', '$']]
  if (type === 'IFCWINDOWSTYLE') return ['IFCWINDOWTYPE', [...head, '$', '.WINDOW.', attributes[9] ?? '$', attributes[10] ?? '$', '$']]
  const added = IFC4_ADDED[type]
  return added === undefined ? [type, attributes] : [type, [...attributes, ...Array<string>(added).fill('$')]]
}

/** One entity as the file writes it: its measures in the file's units, then in the file's schema. */
export function adaptEntity(type: string, attributes: readonly string[], form: IfcForm): readonly [string, readonly string[]] {
  let out = attributes
  const places = IFC_MEASURES[type]
  if (places !== undefined && (form.units.length !== 'm' || form.units.area !== 'm2')) {
    const by = factors(form.units)
    out = attributes.map((attribute, i) => {
      const measure = places[i]
      return measure === undefined ? attribute : scaled(attribute, measure, by)
    })
  }
  return form.schema === 'IFC4' ? asIfc4(type, out) : [type, out]
}

/** An entity as the exporter wrote it, before `adaptEntity`. */
export interface IfcEntity {
  readonly type: string
  readonly attributes: readonly string[]
}

/** The DXF category each kind of element's shapes are on, when it does not hang on the part. */
const LAYER_OF_TYPE: Readonly<Record<string, DxfCategory>> = {
  // A parapet and a module's wall: walls on the outside of what they stand on.
  IFCWALL: 'walls-outside',
  IFCWALLSTANDARDCASE: 'walls-inside',
  IFCDOOR: 'doors',
  IFCWINDOW: 'windows',
  IFCOPENINGELEMENT: 'openings',
  IFCSPACE: 'rooms',
  IFCCOLUMN: 'columns',
  IFCFURNISHINGELEMENT: 'fixtures',
  IFCFLOWTERMINAL: 'fixtures',
  // CMD-56: a massing floor is the only proxy the exporter writes.
  IFCBUILDINGELEMENTPROXY: 'massing',
  IFCSITE: 'site-boundary',
}

const WALLS: ReadonlySet<string> = new Set(['IFCWALL', 'IFCWALLSTANDARDCASE'])
const OPENINGS: ReadonlySet<string> = new Set(['IFCDOOR', 'IFCWINDOW', 'IFCOPENINGELEMENT'])

/** A wall's category as the DXF's: its phase's, in a plan with phases, else its side's. */
function wallCategory(phase: Phase | undefined, outside: boolean): DxfCategory {
  if (phase === 'demolished') return 'walls-demolished'
  if (phase === 'new') return 'walls-new'
  if (phase === 'existing') return 'walls-existing'
  return outside ? 'walls-outside' : 'walls-inside'
}

/**
 * VEW-121: the presentation layers: for each layer the profile names, the shape representations of
 * the elements in its categories, in the order the profile lists the categories and the elements
 * were written. Categories that name one layer (whatever its case) share it, spelled as the first
 * names it. A wall the exporter noted as outside is on the outside walls' layer, a wall or an
 * opening with a phase on its phase's, as the DXF puts them.
 */
export function presentationLayers(
  entities: readonly IfcEntity[],
  pens: Readonly<Record<DxfCategory, DxfPen>>,
  outside: ReadonlySet<number>,
  phases: ReadonlyMap<number, Phase>
): { readonly name: string; readonly items: readonly number[] }[] {
  const order = new Map<string, { name: string; items: number[] }>()
  for (const category of DXF_CATEGORIES) {
    const name = pens[category].layer
    if (!order.has(name.toUpperCase())) order.set(name.toUpperCase(), { name, items: [] })
  }
  const taken = new Set<number>()
  entities.forEach((entity, index) => {
    const element = index + 1
    const plain = LAYER_OF_TYPE[entity.type]
    if (plain === undefined) return
    const phase = phases.get(element)
    const category = WALLS.has(entity.type)
      ? wallCategory(phase, entity.type === 'IFCWALL' || outside.has(element))
      : phase === 'demolished' && OPENINGS.has(entity.type) ? 'openings-demolished' : plain
    const shape = refOf(entity.attributes[6])
    const representations = shape === null ? [] : (entities[shape - 1]?.type === 'IFCPRODUCTDEFINITIONSHAPE' ? refsOf(entities[shape - 1]!.attributes[2]) : [])
    const layer = order.get(pens[category].layer.toUpperCase())!
    for (const representation of representations) {
      if (taken.has(representation)) continue
      taken.add(representation)
      layer.items.push(representation)
    }
  })
  return [...order.values()].filter((layer) => layer.items.length > 0)
}

const refOf = (attribute: string | undefined): number | null => {
  const found = attribute === undefined ? null : /^#(\d+)$/.exec(attribute)
  return found === null ? null : Number(found[1])
}

const refsOf = (attribute: string | undefined): number[] => [...(attribute ?? '').matchAll(/#(\d+)/g)].map((m) => Number(m[1]))
