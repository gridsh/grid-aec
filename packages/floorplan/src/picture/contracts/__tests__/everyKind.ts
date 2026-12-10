/**
 * CON-1: a scene that holds every kind the contract has, once at least: every portal, light,
 * instance, input, texture, volume shape and camera kind, assemblies three deep, and every
 * buffer kind a mesh uses. Rust reads the file TypeScript writes from it, and TypeScript reads
 * the one Rust writes back, so a kind either language reads differently fails a test.
 */
import { SceneBlock } from '../scene'
import type { Assembly, Camera, EngineError, Instance, LineAsk, Lines, LineScene, Mat34, Material, Scene } from '../scene'

const at = (x: number, y: number, z: number): Mat34 => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z]
const SEEN = { camera: true, light: true, reflection: true } as const
const sha = (c: string): string => c.repeat(64)

const thing = (id: string, of: Instance['of'], transform: Mat34, more: Partial<Instance> = {}): Instance => ({
  id,
  of,
  transform,
  copy: null,
  room: null,
  source: 'plan',
  circuit: null,
  visible: SEEN,
  swap: {},
  catcher: false,
  ...more,
})

const plain: Material = {
  id: 'plain',
  finish: null,
  graph: null,
  seed: 0,
  scale: 1,
  layers: [],
  base: { rgb: [0.5, 0.5, 0.5] },
  roughness: { value: 0.5 },
  metal: 0,
  anisotropy: 0,
  grain: 0,
  ior: 1.5,
  coat: 0,
  coatRoughness: 0,
  coatDarkening: 1,
  fuzz: 0,
  fuzzColour: [1, 1, 1],
  fuzzRoughness: 0.5,
  thinFilm: null,
  transmission: 0,
  thin: false,
  panes: 1,
  visibleTransmittance: null,
  visibleReflectance: null,
  coated: false,
  translucent: 0,
  absorption: [0, 0, 0],
  opacity: { value: 1 },
  normalMap: null,
  relief: null,
  glow: null,
  layout: { kind: 'uv', turn: 0, vary: 0 },
}

export const EYE: Camera = {
  id: 'now',
  kind: 'perspective',
  position: [2, 1, 1.6],
  direction: [0, 1, 0],
  up: [0, 0, 1],
  focalLength: 24,
  shift: [0, 0.125],
  projection: { kind: 'pannini', d: 0.5 },
  verticals: 0.8,
  span: 0,
  focus: 5,
  aperture: 2.8,
  near: 0.05,
  width: 1920,
  height: 1080,
  exposure: null,
  showing: 'just-hall',
  cutFloor: 'first',
}

/** The scene and its binary block. */
export function everyKindScene(): { readonly scene: Scene; readonly block: Uint8Array } {
  const block = new SceneBlock()
  const quad = {
    positions: block.add('f32x3', [0, 0, 0, 4, 0, 0, 4, 0, 2.75, 0, 0, 2.75]),
    normals: block.add('f32x3', [0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0]),
    uv: block.add('f32x2', [0, 0, 4, 0, 4, 2.75, 0, 2.75]),
    indices: block.add('u16', [0, 1, 2, 0, 2, 3]),
    triangleMaterials: block.add('u8', [0, 3]),
    edgeDistance: block.add('f32', [0, 0, 0.25, 0.5]),
    cavity: block.add('f32', [0, 0.125, 0.25, 1]),
    heightAboveGround: block.add('f32', [0, 0, 2.75, 2.75]),
    rainExposure: block.add('f32', [1, 1, 0.5, 0.5]),
  }
  const ground = {
    positions: block.add('f32x3', [0, 0, 0, 10, 0, 0, 0, 10, 0]),
    uv: block.add('f32x2', [0, 0, 10, 0, 0, 10]),
    indices: block.add('u32', [0, 1, 2]),
    triangleMaterials: block.add('u32', [2]),
  }
  // A closed tetrahedron: the splat scan's clearing and a mist's shape.
  const box = {
    positions: block.add('f32x3', [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]),
    uv: block.add('f32x2', [0, 0, 1, 0, 0, 1, 1, 1]),
    indices: block.add('u32', [0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]),
    triangleMaterials: block.add('u16', [3, 3, 3, 3]),
  }
  const flatWall = {
    positions: block.add('f32x3', [0, 0, 0, 6, 0, 0, 6, 0, 2.5]),
    uv: block.add('f32x2', [0, 0, 6, 0, 6, 2.5]),
    indices: block.add('u16', [0, 1, 2]),
    triangleMaterials: block.add('u8', [3]),
  }
  const candela = block.add('f32', [800, 760, 600, 420, 120, 0])
  const pixels = block.add('u8', [200, 80, 60, 190, 90, 70, 210, 85, 65, 180, 75, 55])

  const flat: Assembly = {
    id: '@flat',
    instances: [thing('@flat/wall/w1', { mesh: '@flat/wall/w1' }, at(0, 0, 0))],
    lights: [{ id: '@flat/lamp', circuit: '@flat/lamps', lumens: 800, colour: [1, 0.75, 0.5], kind: 'sphere', at: [3, 2, 2.125], radius: 0.0625 }],
    rooms: [{ id: '@flat/room/living', planId: 'living', use: 'living', floor: '@floor', outline: [[[0, 0], [6, 0], [6, 4], [0, 4]]], base: 0, top: 2.5, circuits: ['@flat/lamps'] }],
    portals: [{ id: '@flat/window/w', kind: 'window', sides: ['@flat/room/living', null], outline: [[1, 0, 0.875], [5, 0, 0.875], [5, 0, 2.375], [1, 0, 2.375]], open: 1, transmission: [0.75, 0.75, 0.75] }],
  }
  const floorType: Assembly = {
    id: '@floor',
    instances: [
      thing('@floor/a', { assembly: '@flat' }, at(0, 0, 0), {
        copy: { names: { '@flat/lamps': '@floor/a/lamps', '@flat/room/living': '@floor/a/living' }, without: [], params: {} },
      }),
    ],
    lights: [],
    rooms: [],
    portals: [],
  }
  const tower: Assembly = {
    id: '@tower',
    instances: [
      thing('@tower/f1', { assembly: '@floor' }, at(0, 0, 3.25), {
        copy: { names: { '@floor/a/living': 'f1/room/living-1a' }, without: ['@floor/a/@flat/wall/w1'], params: { '@floor/a/@flat/blind': { drop: 0.5 } } },
      }),
    ],
    lights: [],
    rooms: [],
    portals: [],
  }

  const scene: Scene = {
    contract: 'grid-scene',
    version: 1,
    madeFrom: { plan: sha('a'), style: null, library: sha('b'), models: sha('c') },
    projectId: 'every-kind',
    seed: 42,
    origin: [512345.123456789, 6123456.987654321, 42.5],
    floors: [
      { id: 'first', planId: 'first', level: 3.25, clearHeight: 2.75 },
      { id: 'ground', planId: 'ground', level: 0, clearHeight: 3 },
    ],
    rooms: [
      { id: 'first/room/study', planId: 'study', use: 'office', floor: 'first', outline: [[[0, 0], [3, 0], [3, 3], [0, 3]]], base: 3.25, top: 6, circuits: [] },
      {
        id: 'ground/room/hall',
        planId: 'hall',
        use: 'hall',
        floor: 'ground',
        outline: [
          [[0, 0], [8, 0], [8, 6], [0, 6]],
          [[3, 2], [3, 3], [4, 3], [4, 2]],
        ],
        base: 0,
        top: 3,
        circuits: ['ground/room/hall:ceiling-light', 'ground/room/hall:set:table-lamp'],
      },
    ],
    portals: [
      { id: 'first/rooflight/r1', kind: 'rooflight', sides: ['first/room/study', null], outline: [[1, 1, 6], [2, 1, 6], [2, 2, 6], [1, 2, 6]], open: 1, transmission: [0.75, 0.75, 0.75] },
      { id: 'first/void/v1', kind: 'void', sides: ['first/room/study', 'ground/room/hall'], outline: [[5, 1, 3.25], [7, 1, 3.25], [7, 3, 3.25], [5, 3, 3.25]], open: 1, transmission: [1, 1, 1] },
      { id: 'ground/door/d1', kind: 'door', sides: ['ground/room/hall', null], outline: [[0, 2, 0], [0, 3, 0], [0, 3, 2.125], [0, 2, 2.125]], open: 0.25, transmission: [1, 1, 1] },
      { id: 'ground/glass-wall/g1', kind: 'glass-wall', sides: ['ground/room/hall', null], outline: [[8, 0, 0], [8, 6, 0], [8, 6, 3], [8, 0, 3]], open: 1, transmission: [0.625, 0.625, 0.625] },
      { id: 'ground/opening/o1', kind: 'opening', sides: ['ground/room/hall', 'ground/room/hall'], outline: [[2, 6, 0], [3, 6, 0], [3, 6, 2.5], [2, 6, 2.5]], open: 1, transmission: [1, 1, 1] },
      { id: 'ground/window/w1', kind: 'window', sides: ['ground/room/hall', null], outline: [[1, 0, 0.875], [3, 0, 0.875], [3, 0, 2.375], [1, 0, 2.375]], open: 1, transmission: [0.75, 0.75, 0.75] },
    ],
    meshes: [
      { id: '@flat/wall/w1', positions: flatWall.positions, normals: null, uv: flatWall.uv, indices: flatWall.indices, triangleMaterials: flatWall.triangleMaterials, closed: false, edgeRadius: 0, bevelGroup: null, attributes: {} },
      {
        id: 'ground/wall/w1',
        positions: quad.positions,
        normals: quad.normals,
        uv: quad.uv,
        indices: quad.indices,
        triangleMaterials: quad.triangleMaterials,
        closed: false,
        edgeRadius: 0.002,
        bevelGroup: 'ground/walls',
        attributes: { cavity: quad.cavity, edgeDistance: quad.edgeDistance, heightAboveGround: quad.heightAboveGround, rainExposure: quad.rainExposure },
      },
      { id: 'site/clear/box', positions: box.positions, normals: null, uv: box.uv, indices: box.indices, triangleMaterials: box.triangleMaterials, closed: true, edgeRadius: 0, bevelGroup: null, attributes: {} },
      { id: 'site/ground', positions: ground.positions, normals: null, uv: ground.uv, indices: ground.indices, triangleMaterials: ground.triangleMaterials, closed: false, edgeRadius: 0, bevelGroup: null, attributes: {} },
    ],
    generators: [
      {
        id: 'ground/set/chair-cane',
        recipe: 'seating/chair-frame',
        recipeVersion: 1,
        design: 3,
        params: { back: 'cane', height: 0.82, legs: [0.1, 0.2, 0.3], padded: true },
        materials: { frame: 0, seat: 3 },
        faceSize: 0.003,
      },
    ],
    assemblies: [flat, floorType, tower],
    instances: [
      thing('ground/item/chair-1', { generator: 'ground/set/chair-cane' }, at(1, 2, 0), { room: 'ground/room/hall', source: 'set', swap: { seat: 4 } }),
      thing('ground/object/sofa', { model: 'models/sofa.fbx', sha256: sha('d') }, [0, -1, 0, 4, 1, 0, 0, 5, 0, 0, 1, 0], { room: 'ground/room/hall', catcher: true }),
      thing('ground/wall/w1', { mesh: 'ground/wall/w1' }, at(0, 0, 0), { circuit: 'ground/room/hall:ceiling-light', visible: { camera: true, light: false, reflection: true } }),
      // A mirrored copy: a negative determinant is allowed.
      thing('site/ground', { mesh: 'site/ground' }, [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]),
      thing('tower-1', { assembly: '@tower' }, at(20, 0, 0), {
        copy: { names: { '@tower/f1': 'tower-1/f1' }, without: [], params: {} },
      }),
    ],
    materials: [
      {
        ...plain,
        id: 'brick',
        finish: 'brick',
        graph: {
          nodes: [
            { id: 'bond', kind: 'bond', params: { course: 0.075, joint: 0.01, length: 0.215, pattern: 'stretcher' }, inputs: {} },
            { id: 'hollows', kind: 'attribute', params: { name: 'cavity' }, inputs: {} },
            { id: 'stone', kind: 'noise', params: { colour: [0.625, 0.25, 0.125], size: 0.05 }, inputs: { piece: 'bond.piece' } },
          ],
          outputs: { colour: 'stone.colour', grime: 'hollows.value', height: 'bond.height', rough: 'bond.rough' },
        },
        seed: 7,
        base: { graph: 'colour', tint: [1, 1, 1] },
        roughness: { graph: 'rough', low: 0.625, high: 0.875 },
        relief: { height: { graph: 'height', low: 0, high: 1 }, depth: 0.004 },
        layers: [
          { kind: 'dirt', amount: 0.25, mask: { graph: 'grime', low: 0, high: 1 }, base: { rgb: [0.375, 0.375, 0.25] }, roughness: null },
          { kind: 'wear', amount: 0.5, mask: { value: 0.5 }, base: null, roughness: { value: 0.75 } },
        ],
        normalMap: 0,
        layout: { kind: 'set-out', turn: 0.5, vary: 0.25 },
      },
      { ...plain, id: 'glass', finish: 'double glazing', transmission: 1, thin: true, panes: 2, roughness: { value: 0 }, visibleTransmittance: 0.78, visibleReflectance: 0.13, coated: true, ior: 1.52 },
      {
        ...plain,
        id: 'grass',
        base: { texture: 1, tint: [0.5, 0.75, 0.25] },
        roughness: { texture: 1, low: 0.5, high: 1 },
        layers: [{ kind: 'wet', amount: 0.125, mask: { texture: 1, low: 0, high: 1 }, base: { texture: 0, tint: [1, 1, 1] }, roughness: { texture: 1, low: 0, high: 0.25 } }],
        translucent: 0.25,
        layout: { kind: 'box', turn: 0, vary: 1 },
      },
      {
        ...plain,
        id: 'plaster',
        anisotropy: 0.25,
        grain: 1.5,
        coat: 0.5,
        coatRoughness: 0.25,
        coatDarkening: 0.5,
        fuzz: 0.5,
        fuzzColour: [0.75, 0.75, 0.5],
        fuzzRoughness: 0.25,
        thinFilm: { thickness: 300, ior: 1.4 },
        absorption: [0.125, 0.25, 0.5],
        opacity: { value: 0.875 },
      },
      { ...plain, id: 'screen', roughness: { value: 0.125 }, glow: { colour: { texture: 0, tint: [1, 1, 1] }, cd: 250 }, metal: 0.5 },
    ],
    textures: [
      { name: 'bricks.png', sha256: sha('e'), data: { file: 'textures/bricks.png' }, width: 512, height: 256, channels: 4, space: 'srgb', metres: [1, 0.5] },
      { name: 'noise', sha256: sha('f'), data: { pixels }, width: 2, height: 2, channels: 3, space: 'linear', metres: [0.25, 0.25] },
    ],
    lights: [
      { id: 'ground/item/lamp-1', circuit: 'ground/room/hall:ceiling-light', lumens: 1200, colour: [1, 0.875, 0.75], kind: 'sphere', at: [4, 3, 2.75], radius: 0.05 },
      { id: 'ground/item/lamp-2', circuit: 'ground/room/hall:set:table-lamp', lumens: 400, colour: [1, 0.75, 0.5], kind: 'spot', at: [1, 2, 1.25], toward: [0, 0.6, -0.8], radius: 0.03, angle: 0.7, soft: 0.2 },
      { id: 'ground/item/panel-1', circuit: 'ground/room/hall:ceiling-light', lumens: 3000, colour: [1, 1, 1], kind: 'panel', transform: at(4, 3, 2.98), width: 0.6, depth: 0.6, spread: 1.5 },
      { id: 'site/item/bollard-1', circuit: 'site:bollard', lumens: 300, colour: [1, 0.875, 0.75], kind: 'pattern', at: [2, -2, 0.9], transform: at(2, -2, 0.9), radius: 0.04, candela, vertical: 3, horizontal: 2 },
    ],
    circuits: [
      { id: 'ground/room/hall:ceiling-light', name: 'ceiling lights in the hall', room: 'ground/room/hall', group: 'ceiling', level: 1 },
      { id: 'ground/room/hall:set:table-lamp', name: 'table lamps in the hall', room: 'ground/room/hall', group: 'table lamps', level: 0.5 },
      { id: 'site:bollard', name: 'bollards', room: null, group: 'site', level: 0 },
    ],
    splats: [{ id: 'site/scan/garden', sha256: sha('9'), transform: [2, 0, 0, 1, 0, 2, 0, 1, 0, 0, 2, 0], clear: ['site/clear/box'] }],
    sky: {
      kind: 'computed',
      model: { kind: 'perez', epsilon: 1.25, delta: 0.25 },
      sunToward: [0.25, -0.5, 0.75],
      sunLux: 90000,
      sunColour: [1, 0.96, 0.9],
      sunSize: 0.00925,
      skyLux: 12000,
      haze: 0.1,
      picture: 1,
      ground: [0.2, 0.2, 0.2],
      stars: true,
      cloudCover: 0.25,
      moon: { toward: [0, 0.6, 0.8], lux: 0.25, phase: 0.75 },
    },
    volumes: [
      {
        id: 'ground/mist/hall',
        shape: { box: [[0, 0, 0], [8, 6, 3]] },
        density: 0.004,
        albedo: [0.95, 0.95, 0.95],
        forward: 0.6,
        grid: {
          cells: [16, 12, 6],
          box: [[0, 0, 0], [8, 6, 3]],
          density: { sha256: sha('7'), offset: 0, count: 1152, kind: 'f16' },
          temperature: { sha256: sha('7'), offset: 2304, count: 1152, kind: 'f32' },
        },
      },
      { id: 'site/fog', shape: { height: 2, falloff: 0.5 }, density: 0.001, albedo: [0.9, 0.9, 0.9], forward: 0, grid: null },
      { id: 'site/mist/box', shape: { mesh: 'site/clear/box' }, density: 0.01, albedo: [1, 1, 1], forward: 0.25, grid: null },
    ],
    cameras: [
      { ...EYE, id: 'around', kind: 'around', projection: { kind: 'perspective' }, showing: null, cutFloor: null, exposure: 12 },
      EYE,
      { ...EYE, id: 'plan', kind: 'parallel', position: [4, 3, 20], direction: [0, 0, -1], up: [0, 1, 0], projection: { kind: 'perspective' }, span: 12, showing: 'all-but-site', cutFloor: null },
    ],
    showings: [
      { id: 'all-but-site', hide: ['site/ground'], only: null },
      { id: 'just-hall', hide: [], only: ['ground/room/hall', 'ground/wall/w1'] },
    ],
  }
  return { scene, block: block.bytes() }
}

/** A line scene with every phase and curve kind, and a part drawn by two faces. */
export function everyKindLineScene(): LineScene {
  return {
    contract: 'grid-line-scene',
    version: 1,
    origin: [512345.123456789, 6123456.987654321, 42.5],
    faces: [
      { part: 'ground/slab/s1', kind: 'slab', material: 'concrete', phase: 'existing', rings: [[[0, 0, 0], [8000000, 0, 0], [8000000, 6000000, 0], [0, 6000000, 0]]] },
      {
        part: 'ground/wall/w1',
        kind: 'wall',
        material: null,
        phase: 'new',
        rings: [
          [[0, 0, 0], [4000000, 0, 0], [4000000, 0, 2750000], [0, 0, 2750000]],
          [[1000000, 0, 875000], [3000000, 0, 875000], [3000000, 0, 2375000], [1000000, 0, 2375000]],
        ],
      },
      { part: 'ground/wall/w1', kind: 'wall', material: null, phase: 'new', rings: [[[0, -200000, 0], [4000000, -200000, 0], [4000000, -200000, 2750000], [0, -200000, 2750000]]] },
      { part: 'ground/wall/w2', kind: 'wall', material: 'brick', phase: 'demolished', rings: [[[-9007199254740991, 0, 0], [0, 1, 0], [0, 0, 1]]] },
    ],
    curves: [
      { part: 'ground/wall/c1', kind: 'cylinder', centre: [4000000, 3000000, 0], axis: [0, 0, 1], radius: 2500000, from: 0, to: 1.5707963267948966, height: 3000000 },
      { part: 'roof/dome', kind: 'sphere', centre: [4000000, 3000000, 6000000], axis: [0, 0, 1], radius: 3000000, from: 0, to: 6.283185307179586, height: 0 },
      { part: 'roof/vault', kind: 'vault', centre: [0, 3000000, 3000000], axis: [1, 0, 0], radius: 3000000, from: 0, to: 3.141592653589793, height: 8000000 },
    ],
  }
}

/** A section with figures, and what the crate answers for it. */
export function everyKindLineAsk(): LineAsk {
  return {
    camera: { ...EYE, kind: 'parallel', span: 12, projection: { kind: 'perspective' }, showing: null, cutFloor: null },
    kind: 'section',
    cut: { point: [4, 3, 1.25], toward: [0, 1, 0] },
    lift: { 'ground/door/d1': 0.25 },
    sun: [0.25, -0.5, 0.75],
    show: ['outline', 'cut', 'hidden'],
    figures: { treatment: 'tone', seed: 4, density: 0.5, wish: [{ place: 'hall', activity: 'talk', count: 2, facing: null }] },
  }
}

export function everyKindLines(): Lines {
  return {
    lines: [
      { part: 'figure/1', kind: 'figure', depth: 3.5, points: [[10.5, 20.25], [10.5, 37.75]], arc: null, qi: 0, hiddenBy: [], behindGlass: false },
      {
        part: 'ground/wall/c1',
        kind: 'outline',
        depth: 1.123456789,
        points: [],
        arc: { centre: [40, 30], axes: [[25, 0], [0, 12.5]], start: 0, end: 3.141592653589793 },
        qi: 1,
        hiddenBy: ['ground/wall/w1'],
        behindGlass: true,
      },
    ],
    fills: [
      { part: 'ground/slab/s1', kind: 'cut', material: 'concrete', rings: [[[0, 0], [80, 0], [80, 2.5], [0, 2.5]]] },
      { part: 'ground/wall/w1', kind: 'pattern', material: 'brick', rings: [] },
      { part: 'ground/wall/w1', kind: 'shadow', material: null, rings: [] },
      { part: 'ground/wall/w2', kind: 'tone', material: null, rings: [] },
      { part: 'figure/1', kind: 'figure', material: null, rings: [] },
    ],
    anchors: { 'ground/room/hall': { at: [40.5, 30.25], seen: 0.875 } },
  }
}

export const EVERY_KIND_ERROR: EngineError = { code: 'engine/bad-scene', ids: ['ground/wall/w1'], values: { at: '/meshes/1/indices', rule: 'zero-area', triangle: 1 } }
