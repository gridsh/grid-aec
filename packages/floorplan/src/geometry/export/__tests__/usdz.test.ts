/**
 * VEW-126: the USDZ, a phone's AR file, is the GLB's model written as USD. Read here with a zip
 * reader of the tests' own and the USD text read by its lines, never with the writer's helpers.
 */
import { crc32 } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import type { FloorPlan } from '../../../types/floorplan'
import { exportPlan } from '../../../export/planExport'
import { resolvePlacement } from '../placement'
import { glbToUsda, usdzPackage, USDZ_ALIGNMENT, USDZ_LAYER } from '../usdz'
import { parseGlb, readAccessor, samplePlan } from './glb-reader'

const ids = { projectId: 'p', projectName: 'House', now: new Date('2026-12-01T00:00:00Z') }

/** The files of a zip, by its local headers, each with where its data starts. */
function unzip(bytes: Uint8Array): { name: string; method: number; crc: number; start: number; data: Uint8Array }[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const files = []
  let at = 0
  while (view.getUint32(at, true) === 0x04034b50) {
    const method = view.getUint16(at + 8, true)
    const crc = view.getUint32(at + 14, true)
    const size = view.getUint32(at + 18, true)
    const nameLength = view.getUint16(at + 26, true)
    const extra = view.getUint16(at + 28, true)
    const name = new TextDecoder().decode(bytes.subarray(at + 30, at + 30 + nameLength))
    const start = at + 30 + nameLength + extra
    files.push({ name, method, crc, start, data: bytes.subarray(start, start + size) })
    at = start + size
  }
  expect(view.getUint32(at, true)).toBe(0x02014b50)
  return files
}

/** A GLB of a document and its binary chunk, written here from the spec. */
function glbOf(json: object, bin: Uint8Array): Uint8Array {
  const text = new TextEncoder().encode(JSON.stringify(json))
  const jsonLength = (text.byteLength + 3) & ~3
  const binLength = (bin.byteLength + 3) & ~3
  const out = new Uint8Array(12 + 8 + jsonLength + 8 + binLength)
  const view = new DataView(out.buffer)
  view.setUint32(0, 0x46546c67, true)
  view.setUint32(4, 2, true)
  view.setUint32(8, out.byteLength, true)
  view.setUint32(12, jsonLength, true)
  view.setUint32(16, 0x4e4f534a, true)
  out.set(text, 20)
  out.fill(0x20, 20 + text.byteLength, 20 + jsonLength)
  view.setUint32(20 + jsonLength, binLength, true)
  view.setUint32(24 + jsonLength, 0x004e4942, true)
  out.set(bin, 28 + jsonLength)
  return out
}

/** The layer of a USDZ, as text. */
function layerOf(usdz: Uint8Array): string {
  const files = unzip(usdz)
  expect(files.map((file) => file.name)).toEqual([USDZ_LAYER])
  return new TextDecoder().decode(files[0]!.data)
}

/** Each `def Mesh "name"` and the points written under it, as numbers. */
function usdMeshes(usda: string): Map<string, number[][]> {
  const out = new Map<string, number[][]>()
  for (const m of usda.matchAll(/def Mesh "([^"]+)"[\s\S]*?point3f\[\] points = \[([^\]]*)\]/g)) {
    out.set(m[1]!, [...m[2]!.matchAll(/\(([^)]*)\)/g)].map((p) => p[1]!.split(',').map(Number)))
  }
  return out
}

describe('a USDZ for a phone\'s AR view (VEW-126)', () => {
  const plan = samplePlan() as FloorPlan

  it('is a zip of one USD layer, stored, its data on a 64-byte boundary, with its CRC', () => {
    const usdz = exportPlan(plan, 'usdz', ids).data as Uint8Array
    const [file] = unzip(usdz)
    expect(file!.method).toBe(0)
    expect(file!.start % USDZ_ALIGNMENT).toBe(0)
    expect(file!.crc).toBe(crc32(file!.data) >>> 0)
    expect(new TextDecoder().decode(file!.data).startsWith('#usda 1.0\n')).toBe(true)
  })

  it('aligns every file\'s data, whatever the lengths of their names and data', () => {
    const files = ['a', 'bb.usda', 'c'.repeat(31), 'd'.repeat(33)].map((name, k) => ({ name, data: new Uint8Array(k * 7 + 1).fill(65 + k) }))
    const read = unzip(usdzPackage(files))
    expect(read.map((file) => file.name)).toEqual(files.map((file) => file.name))
    for (const [k, file] of read.entries()) {
      expect(file.start % USDZ_ALIGNMENT, file.name).toBe(0)
      expect([...file.data]).toEqual([...files[k]!.data])
    }
  })

  it('is in metres and Y up, its default prim the building', () => {
    const usda = layerOf(exportPlan(plan, 'usdz', ids).data as Uint8Array)
    expect(usda).toContain('metersPerUnit = 1\n')
    expect(usda).toContain('upAxis = "Y"\n')
    expect(usda).toContain('defaultPrim = "building"\n')
    expect(usda).toMatch(/^def Xform "building"/m)
  })

  it('holds every mesh of the GLB, by its name, with the same points', () => {
    const glb = parseGlb(exportPlan(plan, 'glb', ids).data as Uint8Array)
    const usd = usdMeshes(layerOf(exportPlan(plan, 'usdz', ids).data as Uint8Array))
    const named = (glb.json.nodes ?? []).filter((node) => node.mesh !== undefined)
    expect(named.length).toBeGreaterThan(5)
    // In the hierarchy's order, which the GLB's list of nodes need not follow.
    expect([...usd.keys()].sort()).toEqual(named.map((node) => node.name!).sort())
    for (const node of named) {
      const points = readAccessor(glb, glb.json.meshes![node.mesh!]!.primitives[0]!.attributes['POSITION']!)
      const written = usd.get(node.name!)!
      expect(written.length, node.name).toBe(points.length)
      for (const [k, p] of points.entries()) for (const c of [0, 1, 2]) expect(Math.fround(written[k]![c]!)).toBe(p[c])
    }
  })

  it('binds each mesh to a material named as the GLB names it, a UsdPreviewSurface of its colour', () => {
    const glb = parseGlb(exportPlan(plan, 'glb', ids).data as Uint8Array)
    const usda = layerOf(exportPlan(plan, 'usdz', ids).data as Uint8Array)
    const names = (glb.json.materials as { name: string }[]).map((m) => m.name)
    expect(names).toContain('wall')
    const written = [...usda.matchAll(/def Material "([^"]+)"/g)].map((m) => m[1])
    expect(written).toEqual(names)
    expect(usda).toContain('rel material:binding = </building/Materials/wall>')
    expect(usda.match(/info:id = "UsdPreviewSurface"/g)).toHaveLength(names.length)
    const wall = (glb.json.materials as { name: string; pbrMetallicRoughness: { baseColorFactor: number[] } }[]).find((m) => m.name === 'wall')!
    const [r, g, b] = wall.pbrMetallicRoughness.baseColorFactor.map((v) => Math.fround(v))
    const colour = /def Material "wall"[\s\S]*?inputs:diffuseColor = \(([^)]*)\)/.exec(usda)![1]!.split(',').map((v) => Math.fround(Number(v)))
    expect(colour).toEqual([r, g, b])
    // Glass stays see-through.
    expect(/def Material "glass"[\s\S]*?inputs:opacity = ([0-9.]+)/.exec(usda)![1]).not.toBe('1')
  })

  it('moves and sizes the root as the GLB does, for origin and modelScale', () => {
    const placement = resolvePlacement(plan, { origin: 'centre', scale: 0.02 })!
    const glbRoot = (() => {
      const glb = parseGlb(exportPlan(plan, 'glb', { ...ids, placement }).data as Uint8Array)
      return glb.json.nodes![glb.json.scenes![0]!.nodes![0]!]! as { name: string; translation?: number[]; scale?: number[] }
    })()
    const usda = layerOf(exportPlan(plan, 'usdz', { ...ids, placement }).data as Uint8Array)
    const root = usda.slice(usda.indexOf('def Xform "building"'))
    const translate = /double3 xformOp:translate = \(([^)]*)\)/.exec(root)![1]!.split(',').map(Number)
    expect(translate.map((v) => Math.fround(v))).toEqual(glbRoot.translation!.map((v) => Math.fround(v)))
    expect(root).toMatch(/^ {4}float3 xformOp:scale = \(0\.02, 0\.02, 0\.02\)$/m)
    expect(root).toContain('uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:scale"]')
    expect(usda).toContain('gridExport')
  })

  it('makes a name USD cannot take into one, kept apart, and keeps the name it had as displayName', () => {
    const odd: FloorPlan = { ...plan, floors: [{ id: '1st floor', name: 'First', level: 0 }], walls: plan.walls.map((wall) => ({ ...wall, floor: '1st floor' })) }
    const usda = layerOf(exportPlan(odd, 'usdz', { ...ids, floorId: '1st floor' }).data as Uint8Array)
    expect(usda).toMatch(/def Xform "_1st_floor" \(\n {4}displayName = "1st floor"/)
    for (const [, name] of usda.matchAll(/def \w+ "([^"]+)"/g)) expect(name).toMatch(/^[A-Za-z_][A-Za-z0-9_]*$/)
  })

  it('carries each part\'s extras and what the file leaves out as customData, with no label among them', () => {
    const usda = layerOf(exportPlan(plan, 'usdz', ids).data as Uint8Array)
    expect(usda).toContain('string gridExtras = "{\\"gridId\\":\\"w1\\",\\"gridKind\\":\\"wall\\"')
    expect(usda).toMatch(/customLayerData = \{\n {8}string gridAsset = "\{/)
    expect(usda).not.toContain('label')
  })

  it('writes no light and no camera', () => {
    const glb = parseGlb(exportPlan(plan, 'glb', ids).data as Uint8Array)
    const json = glb.json as unknown as { nodes: object[]; scenes: { nodes: number[] }[] }
    const k = json.nodes.length
    // A camera node and a light node as roots, as a GLB with a saved view and the sun has them.
    const lit = { ...json, nodes: [...json.nodes, { name: 'view_a', camera: 0 }, { name: 'sun', extensions: { KHR_lights_punctual: { light: 0 } } }], scenes: [{ nodes: [...json.scenes[0]!.nodes, k, k + 1] }], cameras: [{ type: 'perspective', perspective: { yfov: 1, znear: 0.1 } }] }
    const usda = glbToUsda(glbOf(lit, glb.bin!))
    expect(usda).not.toMatch(/view_a|"sun"|Light|Camera/)
    expect(usda).toContain('defaultPrim = "building"')
  })

  it('gives the same bytes for the same plan', () => {
    const a = exportPlan(plan, 'usdz', ids).data as Uint8Array
    const b = exportPlan(plan, 'usdz', ids).data as Uint8Array
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true)
  })

  it('writes a plan of nothing as a layer with an empty root, and says it holds nothing', () => {
    const made = exportPlan({ version: '1', units: 'm', walls: [], rooms: [], openings: [] }, 'usdz', ids)
    expect(made.empty).toBe(true)
    expect(layerOf(made.data as Uint8Array)).toMatch(/defaultPrim = "model"[\s\S]*def Xform "model"/)
  })
})
