/**
 * VEW-126: USDZ, the file a phone opens in its AR view (Apple's AR Quick Look reads it as it is).
 *
 * The USDZ is the GLB written again: `glbToUsdz` reads the GLB Grid has just written and writes
 * the same nodes, meshes and materials as USD, so the two files are one model and every choice
 * the GLB makes (its parts, their names and groups, a leaf on its hinge, the site, the node that
 * places and scales the model) is made once, in `gltf.ts`.
 *
 * - The layer is USD's text form (`.usda`), metres (`metersPerUnit = 1`) and Y up, as the GLB.
 *   Its default prim is the GLB's root node.
 * - Each node is an `Xform` with the GLB's translation, rotation and scale; a node with a mesh is
 *   a `Mesh` with the GLB's points, flat normals and texture coordinates in metres (`primvars:st`,
 *   v turned up as USD reads it), every face a triangle, wound as the GLB winds it.
 * - Each material is a `Material` with a `UsdPreviewSurface` of the GLB's colour, opacity and
 *   roughness and no metal, under `Materials` in the root, named as the GLB names it.
 * - USD names are letters, digits and `_`, not starting with a digit: a name that is not one is
 *   made one, kept apart from its siblings', and the GLB's name stays as the prim's `displayName`.
 * - A node's `extras` and the file's `asset.extras` (the label, what is left out, `gridExport`)
 *   go into `customData` and `customLayerData` as their JSON text.
 * - The sun's light and the saved views' cameras are not written: an AR view lights the model with
 *   the room's own light and sees it through the person's own eye.
 *
 * The package is a zip of that one layer, stored and not compressed, its data starting on a
 * 64-byte boundary, as the USDZ format asks. Pure and total, as the GLB: the same GLB gives the
 * same bytes.
 */

const GLB_MAGIC = 0x46546c67 // "glTF"
const CHUNK_JSON = 0x4e4f534a // "JSON"
const CHUNK_BIN = 0x004e4942 // "BIN\0"
const FLOAT = 5126
const UNSIGNED_INT = 5125
const UNSIGNED_SHORT = 5123

/** The name of the layer inside the package; the first file of a USDZ is the one opened. */
export const USDZ_LAYER = 'model.usda'

/** The name of the scope that holds the materials, in the root prim. */
export const USD_MATERIALS_SCOPE = 'Materials'

/** The root prim's name when the GLB has no one root node to give it (a file of nothing). */
export const USD_MODEL_PRIM = 'model'

interface GltfNode {
  readonly name?: string
  readonly mesh?: number
  readonly camera?: number
  readonly children?: readonly number[]
  readonly translation?: readonly number[]
  readonly rotation?: readonly number[]
  readonly scale?: readonly number[]
  readonly extras?: unknown
  readonly extensions?: Readonly<Record<string, unknown>>
}

interface GltfPrimitive {
  readonly attributes: Readonly<Record<string, number>>
  readonly indices?: number
  readonly material?: number
}

interface GltfMaterial {
  readonly name?: string
  readonly pbrMetallicRoughness?: { readonly baseColorFactor?: readonly number[]; readonly metallicFactor?: number; readonly roughnessFactor?: number }
  readonly doubleSided?: boolean
  readonly extras?: unknown
}

interface GltfAccessor {
  readonly bufferView?: number
  readonly byteOffset?: number
  readonly componentType: number
  readonly count: number
  readonly type: string
}

interface GltfDocument {
  readonly asset?: { readonly extras?: unknown }
  readonly scene?: number
  readonly scenes?: readonly { readonly nodes?: readonly number[] }[]
  readonly nodes?: readonly GltfNode[]
  readonly meshes?: readonly { readonly name?: string; readonly primitives: readonly GltfPrimitive[] }[]
  readonly materials?: readonly GltfMaterial[]
  readonly accessors?: readonly GltfAccessor[]
  readonly bufferViews?: readonly { readonly byteOffset?: number; readonly byteLength: number; readonly byteStride?: number }[]
}

/** The GLB's JSON and its binary chunk. Grid's own GLB is read, so a file that is not one throws. */
function readGlb(glb: Uint8Array): { doc: GltfDocument; bin: Uint8Array } {
  const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength)
  if (glb.byteLength < 20 || view.getUint32(0, true) !== GLB_MAGIC) throw new Error('not a GLB')
  let doc: GltfDocument | null = null
  let bin: Uint8Array = new Uint8Array(0)
  for (let at = 12; at + 8 <= glb.byteLength; ) {
    const length = view.getUint32(at, true)
    const type = view.getUint32(at + 4, true)
    const body = glb.subarray(at + 8, at + 8 + length)
    if (type === CHUNK_JSON) doc = JSON.parse(new TextDecoder().decode(body)) as GltfDocument
    else if (type === CHUNK_BIN) bin = body
    at += 8 + length
  }
  if (doc === null) throw new Error('a GLB with no JSON')
  return { doc, bin }
}

const WIDTH: Readonly<Record<string, number>> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }

/** An accessor's rows, each its components as numbers. */
function rowsOf(doc: GltfDocument, bin: Uint8Array, index: number | undefined): number[][] {
  const accessor = index === undefined ? undefined : doc.accessors?.[index]
  if (accessor === undefined || accessor.bufferView === undefined) return []
  const bufferView = doc.bufferViews?.[accessor.bufferView]
  if (bufferView === undefined) return []
  const width = WIDTH[accessor.type] ?? 1
  const size = accessor.componentType === FLOAT || accessor.componentType === UNSIGNED_INT ? 4 : accessor.componentType === UNSIGNED_SHORT ? 2 : 1
  const stride = bufferView.byteStride ?? width * size
  const view = new DataView(bin.buffer, bin.byteOffset + (bufferView.byteOffset ?? 0) + (accessor.byteOffset ?? 0))
  const rows: number[][] = []
  for (let k = 0; k < accessor.count; k++) {
    const row: number[] = []
    for (let c = 0; c < width; c++) {
      const at = k * stride + c * size
      row.push(accessor.componentType === FLOAT ? view.getFloat32(at, true) : accessor.componentType === UNSIGNED_INT ? view.getUint32(at, true) : accessor.componentType === UNSIGNED_SHORT ? view.getUint16(at, true) : view.getUint8(at))
    }
    rows.push(row)
  }
  return rows
}

/**
 * A number as the layer writes it: the shortest text that reads back as the same 32-bit float, as
 * the GLB stores it, so the USDZ holds the GLB's own values; never -0.
 */
function num(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '0'
  const stored = Math.fround(value)
  for (let digits = 1; digits < 10; digits++) {
    const text = String(Number(stored.toPrecision(digits)))
    if (Math.fround(Number(text)) === stored) return text
  }
  return String(stored)
}

const tuple = (row: readonly number[]): string => `(${row.map(num).join(', ')})`
const list = (rows: readonly (readonly number[])[]): string => `[${rows.map(tuple).join(', ')}]`

/**
 * A string as USD's text writes it, in double quotes. The JSON it carries is already escaped by
 * JSON; markup and the characters that turn text round are written as \u escapes too, as the GLB
 * writes them, so no tool that reads the file's bytes as text finds markup in it.
 */
function quoted(text: string): string {
  const safe = text.replace(/[<>&\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)
  return `"${safe.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t')}"`
}

/** A JSON value as a quoted string, escaped as `quoted` says. */
const jsonText = (value: unknown): string => quoted(JSON.stringify(value))

/** A USD name for `wanted`: letters, digits and `_`, not starting with a digit, and none of `taken`. */
function primName(wanted: string | undefined, fallback: string, taken: Set<string>): string {
  let base = (wanted ?? '').replace(/[^A-Za-z0-9_]/g, '_')
  if (base === '') base = fallback
  if (/^[0-9]/.test(base)) base = `_${base}`
  let name = base
  for (let k = 2; taken.has(name); k++) name = `${base}_${k}`
  taken.add(name)
  return name
}

/** The metadata block of a prim: its `displayName` when its name had to change, and its extras. */
function metadata(original: string | undefined, name: string, extras: unknown, schemas: string | null, pad: string): string {
  const lines: string[] = []
  if (schemas !== null) lines.push(`prepend apiSchemas = [${quoted(schemas)}]`)
  if (original !== undefined && original !== name) lines.push(`displayName = ${quoted(original)}`)
  if (extras !== undefined) lines.push(`customData = {\n${pad}        string gridExtras = ${jsonText(extras)}\n${pad}    }`)
  return lines.length === 0 ? '' : ` (\n${lines.map((line) => `${pad}    ${line}`).join('\n')}\n${pad})`
}

/** A node's translation, rotation and scale as USD's transform operations, in glTF's order. */
function transform(node: GltfNode, pad: string): string[] {
  const ops: string[] = []
  const lines: string[] = []
  if (node.translation !== undefined) {
    lines.push(`${pad}double3 xformOp:translate = ${tuple(node.translation)}`)
    ops.push('"xformOp:translate"')
  }
  if (node.rotation !== undefined) {
    const [x = 0, y = 0, z = 0, w = 1] = node.rotation
    lines.push(`${pad}quatf xformOp:orient = ${tuple([w, x, y, z])}`)
    ops.push('"xformOp:orient"')
  }
  if (node.scale !== undefined) {
    lines.push(`${pad}float3 xformOp:scale = ${tuple(node.scale)}`)
    ops.push('"xformOp:scale"')
  }
  if (ops.length > 0) lines.push(`${pad}uniform token[] xformOpOrder = [${ops.join(', ')}]`)
  return lines
}

/** The attributes of one primitive as a USD mesh, its material bound by its path. */
function meshBody(doc: GltfDocument, bin: Uint8Array, primitive: GltfPrimitive, materialPaths: readonly string[], pad: string): string[] {
  const points = rowsOf(doc, bin, primitive.attributes['POSITION'])
  const normals = rowsOf(doc, bin, primitive.attributes['NORMAL'])
  const uvs = rowsOf(doc, bin, primitive.attributes['TEXCOORD_0'])
  const indices = primitive.indices === undefined ? points.map((_, k) => k) : rowsOf(doc, bin, primitive.indices).map((row) => row[0]!)
  const faces = Math.floor(indices.length / 3)
  const lo = [Infinity, Infinity, Infinity]
  const hi = [-Infinity, -Infinity, -Infinity]
  for (const p of points) for (let c = 0; c < 3; c++) {
    lo[c] = Math.min(lo[c]!, p[c]!)
    hi[c] = Math.max(hi[c]!, p[c]!)
  }
  const material = primitive.material === undefined ? undefined : doc.materials?.[primitive.material]
  const lines = [
    `${pad}uniform bool doubleSided = ${material?.doubleSided === true ? 1 : 0}`,
    `${pad}float3[] extent = ${points.length === 0 ? '[]' : list([lo, hi])}`,
    `${pad}int[] faceVertexCounts = [${Array<string>(faces).fill('3').join(', ')}]`,
    `${pad}int[] faceVertexIndices = [${indices.slice(0, faces * 3).join(', ')}]`,
    `${pad}point3f[] points = ${list(points)}`,
  ]
  if (normals.length === points.length && normals.length > 0) lines.push(`${pad}normal3f[] normals = ${list(normals)} (\n${pad}    interpolation = "vertex"\n${pad})`)
  // glTF's v runs down the picture, USD's t up it.
  if (uvs.length === points.length && uvs.length > 0) lines.push(`${pad}texCoord2f[] primvars:st = ${list(uvs.map(([u = 0, v = 0]) => [u, 1 - v]))} (\n${pad}    interpolation = "vertex"\n${pad})`)
  if (primitive.material !== undefined && materialPaths[primitive.material] !== undefined) lines.push(`${pad}rel material:binding = <${materialPaths[primitive.material]}>`)
  lines.push(`${pad}uniform token subdivisionScheme = "none"`)
  return lines
}

/** Whether a node is the sun's light or a saved view's camera, which the USDZ leaves out. */
const leftOutOfAr = (node: GltfNode): boolean => node.camera !== undefined || node.extensions?.['KHR_lights_punctual'] !== undefined

/** A material as a `Material` with its `UsdPreviewSurface`. */
function materialPrim(material: GltfMaterial, name: string, path: string, pad: string): string {
  const pbr = material.pbrMetallicRoughness ?? {}
  const [r = 1, g = 1, b = 1, a = 1] = pbr.baseColorFactor ?? []
  const inner = `${pad}    `
  return [
    `${pad}def Material ${quoted(name)}${metadata(material.name, name, material.extras, null, pad)}`,
    `${pad}{`,
    `${inner}token outputs:surface.connect = <${path}/surface.outputs:surface>`,
    '',
    `${inner}def Shader "surface"`,
    `${inner}{`,
    `${inner}    uniform token info:id = "UsdPreviewSurface"`,
    `${inner}    color3f inputs:diffuseColor = ${tuple([r, g, b])}`,
    `${inner}    float inputs:metallic = ${num(pbr.metallicFactor ?? 1)}`,
    `${inner}    float inputs:opacity = ${num(a)}`,
    `${inner}    float inputs:roughness = ${num(pbr.roughnessFactor ?? 1)}`,
    `${inner}    token outputs:surface`,
    `${inner}}`,
    `${pad}}`,
  ].join('\n')
}

/**
 * The GLB as a USD layer, in USD's text form. Its root prim is the GLB's one root node (the
 * building, or the one floor), else `model` holding the roots; `Materials` is in it.
 */
export function glbToUsda(glb: Uint8Array): string {
  const { doc, bin } = readGlb(glb)
  const nodes = doc.nodes ?? []
  const roots = (doc.scenes?.[doc.scene ?? 0]?.nodes ?? []).filter((k) => nodes[k] !== undefined && !leftOutOfAr(nodes[k]!))
  const single = roots.length === 1 ? nodes[roots[0]!]! : null
  const rootName = primName(single?.name, USD_MODEL_PRIM, new Set())
  const rootPath = `/${rootName}`
  // The materials' scope is named first, so no node of the root takes its name.
  const rootChildren = new Set<string>([USD_MATERIALS_SCOPE])
  const materialNames = new Set<string>()
  const materials = (doc.materials ?? []).map((material, k) => {
    const name = primName(material.name, `material_${k}`, materialNames)
    return { material, name, path: `${rootPath}/${USD_MATERIALS_SCOPE}/${name}` }
  })
  const materialPaths = materials.map((m) => m.path)

  const nodePrim = (index: number, taken: Set<string>, depth: number, seen: ReadonlySet<number>): string => {
    const node = nodes[index]!
    const pad = '    '.repeat(depth)
    const name = primName(node.name, `node_${index}`, taken)
    return primOf(node, name, pad, depth, new Set([...seen, index]))
  }

  /** A node's prim: a `Mesh` for a node of one primitive and no children, else an `Xform`. */
  const primOf = (node: GltfNode, name: string, pad: string, depth: number, seen: ReadonlySet<number>, extra: readonly string[] = []): string => {
    const inner = `${pad}    `
    const primitives = node.mesh === undefined ? [] : (doc.meshes?.[node.mesh]?.primitives ?? [])
    const children = (node.children ?? []).filter((k) => nodes[k] !== undefined && !seen.has(k) && !leftOutOfAr(nodes[k]!))
    const taken = new Set<string>(depth === 0 ? rootChildren : [])
    const asMesh = primitives.length === 1 && children.length === 0 && extra.length === 0
    const lines = [`${pad}def ${asMesh ? 'Mesh' : 'Xform'} ${quoted(name)}${metadata(node.name, name, node.extras, asMesh && primitives[0]!.material !== undefined ? 'MaterialBindingAPI' : null, pad)}`, `${pad}{`]
    lines.push(...transform(node, inner))
    if (asMesh) lines.push(...meshBody(doc, bin, primitives[0]!, materialPaths, inner))
    const body: string[] = [...extra]
    if (!asMesh) {
      for (const [k, primitive] of primitives.entries()) {
        const child = primName(primitives.length === 1 ? 'mesh' : `mesh_${k}`, 'mesh', taken)
        const schemas = primitive.material === undefined ? null : 'MaterialBindingAPI'
        body.push([`${inner}def Mesh ${quoted(child)}${metadata(undefined, child, undefined, schemas, inner)}`, `${inner}{`, ...meshBody(doc, bin, primitive, materialPaths, `${inner}    `), `${inner}}`].join('\n'))
      }
    }
    for (const child of children) body.push(nodePrim(child, taken, depth + 1, seen))
    for (const part of body) lines.push('', part)
    lines.push(`${pad}}`)
    return lines.join('\n')
  }

  const scope = materials.length === 0
    ? []
    : [[`    def Scope ${quoted(USD_MATERIALS_SCOPE)}`, '    {', materials.map((m) => materialPrim(m.material, m.name, m.path, '        ')).join('\n\n'), '    }'].join('\n')]
  const rootNode: GltfNode = single ?? { name: USD_MODEL_PRIM }
  const rootSeen = new Set(single === null ? [] : roots)
  let root: string
  if (single !== null) root = primOf(rootNode, rootName, '', 0, rootSeen, scope)
  else {
    const taken = new Set(rootChildren)
    root = primOf({ name: USD_MODEL_PRIM }, rootName, '', 0, rootSeen, [...scope, ...roots.map((k) => nodePrim(k, taken, 1, rootSeen))])
  }
  const layerData = doc.asset?.extras === undefined ? '' : `    customLayerData = {\n        string gridAsset = ${jsonText(doc.asset.extras)}\n    }\n`
  return `#usda 1.0\n(\n${layerData}    defaultPrim = ${quoted(rootName)}\n    metersPerUnit = 1\n    upAxis = "Y"\n)\n\n${root}\n`
}

/** The CRC-32 a zip records for each file, the polynomial reversed (0xEDB88320). */
const CRC_TABLE = ((): Uint32Array => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

/** The boundary every file's data starts on in a USDZ. */
export const USDZ_ALIGNMENT = 64

const LOCAL_HEADER = 30
const CENTRAL_HEADER = 46
const END_RECORD = 22
/** The extra field that pads a file's header to the boundary: its id and its length take four bytes. */
const PADDING_ID = 0x1986
/** 1980-01-01 00:00, the zip's first day, so the same layer gives the same bytes. */
const DOS_DATE = (0 << 9) | (1 << 5) | 1

/**
 * Files in a zip as a USDZ holds them: stored, not compressed, each file's data starting on a
 * 64-byte boundary (an extra field in its local header pads it there), the first file the layer
 * opened.
 */
export function usdzPackage(files: readonly { readonly name: string; readonly data: Uint8Array }[]): Uint8Array {
  const encoder = new TextEncoder()
  const entries = files.map((file) => ({ name: encoder.encode(file.name), data: file.data, crc: crc32(file.data), offset: 0, pad: 0 }))
  let at = 0
  for (const entry of entries) {
    entry.offset = at
    const before = at + LOCAL_HEADER + entry.name.byteLength
    let pad = (USDZ_ALIGNMENT - (before % USDZ_ALIGNMENT)) % USDZ_ALIGNMENT
    if (pad > 0 && pad < 4) pad += USDZ_ALIGNMENT
    entry.pad = pad
    at = before + pad + entry.data.byteLength
  }
  const centralStart = at
  const centralSize = entries.reduce((sum, entry) => sum + CENTRAL_HEADER + entry.name.byteLength, 0)
  const out = new Uint8Array(centralStart + centralSize + END_RECORD)
  const view = new DataView(out.buffer)
  /** The fields a local header and a central header share, from the version needed on. */
  const shared = (p: number, entry: (typeof entries)[number], extra: number): void => {
    view.setUint16(p, 20, true) // version needed: 2.0
    view.setUint16(p + 2, 0, true) // flags
    view.setUint16(p + 4, 0, true) // stored
    view.setUint16(p + 6, 0, true) // time
    view.setUint16(p + 8, DOS_DATE, true)
    view.setUint32(p + 10, entry.crc, true)
    view.setUint32(p + 14, entry.data.byteLength, true)
    view.setUint32(p + 18, entry.data.byteLength, true)
    view.setUint16(p + 22, entry.name.byteLength, true)
    view.setUint16(p + 24, extra, true)
  }
  for (const entry of entries) {
    const p = entry.offset
    view.setUint32(p, 0x04034b50, true)
    shared(p + 4, entry, entry.pad)
    out.set(entry.name, p + LOCAL_HEADER)
    const extraAt = p + LOCAL_HEADER + entry.name.byteLength
    if (entry.pad > 0) {
      view.setUint16(extraAt, PADDING_ID, true)
      view.setUint16(extraAt + 2, entry.pad - 4, true)
    }
    out.set(entry.data, extraAt + entry.pad)
  }
  let c = centralStart
  for (const entry of entries) {
    view.setUint32(c, 0x02014b50, true)
    view.setUint16(c + 4, 20, true) // made by: 2.0
    shared(c + 6, entry, 0)
    // Comment length, disk, internal and external attributes stay 0.
    view.setUint32(c + 42, entry.offset, true)
    out.set(entry.name, c + CENTRAL_HEADER)
    c += CENTRAL_HEADER + entry.name.byteLength
  }
  view.setUint32(c, 0x06054b50, true)
  view.setUint16(c + 8, entries.length, true)
  view.setUint16(c + 10, entries.length, true)
  view.setUint32(c + 12, centralSize, true)
  view.setUint32(c + 16, centralStart, true)
  return out
}

/** VEW-126: the GLB as a USDZ: its USD layer (`glbToUsda`) alone in the package. */
export function glbToUsdz(glb: Uint8Array): Uint8Array {
  return usdzPackage([{ name: USDZ_LAYER, data: new TextEncoder().encode(glbToUsda(glb)) }])
}
