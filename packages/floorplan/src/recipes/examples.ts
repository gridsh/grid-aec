/**
 * Worked examples of the set recipe language (SHP-7a), as data: each is read, and accepted at
 * every input's least, start and most, by the tests. They show one thing each:
 *
 * - `louvres`: facts of the host, a `let`, a step kept by `when`, a repeat, a kit part placed
 *   from one anchor to another, and a join over every shape a pattern names.
 * - `brick-screen`: a flat grammar doing what a nested loop would: one course is repeated, a
 *   second set half a brick along, and the pair is arrayed up the wall, so a long screen stays
 *   within the repeat limit.
 * - `spiral-stair`: sine and cosine in degrees, a count worked out from the size, and a check.
 * - `chair`: a size range, design draws (a clipped normal, a uniform and a weighted pick), a
 *   placing's own variation, material slots, parts at the corners of a face, two steps with one
 *   name kept by opposite conditions, named anchors and checks.
 * - `shelf-run` and the `shelf-bay` it uses: another recipe used with values, repeated along the
 *   host.
 *
 * Grid's own, under Grid's licence.
 */
import type { Recipe } from './types'

export const LOUVRES: Recipe = {
  recipe: 'louvres',
  version: 2,
  name: 'Louvres',
  out: 'screen',
  slots: { frame: 'metal', blades: 'timber' },
  inputs: { gap: { start: 0.15, least: 0.05, most: 0.5, unit: 'm' }, tilt: { start: 'sun.altitude', least: 0, most: 80, unit: 'deg' } },
  steps: [
    { let: 'n', be: 'floor(host.height / gap)' },
    { op: 'box', name: 'post', size: [0.05, 0.12, 'host.height'], at: [0.025, 0, 0] },
    { op: 'place', name: 'post-far', of: 'post', at: ['host.width - 0.05', 0, 0], turn: [0, 0, 0], scale: [1, 1, 1] },
    { op: 'place', name: 'post-mid', of: 'post', at: ['host.width / 2 - 0.025', 0, 0], turn: [0, 0, 0], scale: [1, 1, 1], when: 'host.width > 2.4' },
    { op: 'box', name: 'blade', size: ['host.width - 0.1', 0.12, 0.02], at: ['host.width / 2', 0, 0] },
    { op: 'place', name: 'blade-${i}', of: 'blade', at: [0, 0, 'i * gap + gap / 2'], turn: ['0 - tilt', 0, 0], scale: [1, 1, 1], repeat: { i: [0, 'n'] } },
    { part: 'rail', name: 'cap', size: ['host.width', 0.14, 0.04], place: { from: 'post.top', to: 'post-far.top' }, slot: 'frame' },
    { op: 'join', name: 'screen', of: 'post', with: ['post-*', 'blade-*', 'cap'] },
  ],
}

export const BRICK_SCREEN: Recipe = {
  recipe: 'walls/brick-screen',
  version: 1,
  name: 'Brick screen',
  family: 'walls',
  out: 'screen',
  slots: { brick: 'brick' },
  inputs: { open: { start: 0.5, least: 0, most: 0.8, unit: 'share' }, joint: { start: 0.01, least: 0.005, most: 0.02, unit: 'm' } },
  steps: [
    { let: 'course', be: '0.065 + joint' },
    { let: 'pitch', be: '0.215 * (1 + open) + joint' },
    { let: 'columns', be: 'max(1, floor(host.length / pitch))' },
    { let: 'pairs', be: 'max(1, floor(host.height / course / 2))' },
    { op: 'box', name: 'brick', size: [0.215, 0.1025, 0.065], at: [0, 0, 0] },
    { op: 'place', name: 'low-${c}', of: 'brick', at: ['c * pitch', 0, 0], turn: [0, 0, 0], scale: [1, 1, 1], repeat: { c: [1, 'columns'] } },
    { op: 'place', name: 'high-${c}', of: 'brick', at: ['c * pitch + pitch / 2', 0, 'course'], turn: [0, 0, 0], scale: [1, 1, 1], repeat: { c: [0, 'columns'] } },
    { op: 'join', name: 'pair', of: 'brick', with: ['low-*', 'high-*'] },
    { op: 'array', name: 'screen', of: 'pair', count: 'pairs', step: [0, 0, '2 * course'], turn: 0 },
  ],
}

export const SPIRAL_STAIR: Recipe = {
  recipe: 'stairs/spiral',
  version: 1,
  name: 'Spiral stair',
  family: 'stairs',
  out: 'stair',
  size: { width: [1.2, 2.4], depth: [1.2, 2.4], height: [2.2, 4.5] },
  inputs: { sweep: { start: 330, least: 270, most: 390, unit: 'deg' } },
  slots: { treads: 'timber', post: 'metal' },
  steps: [
    { let: 'treads', be: 'ceil(size.height / 0.22) - 1' },
    { let: 'rise', be: 'size.height / (treads + 1)' },
    { let: 'turnEach', be: 'sweep / treads' },
    { let: 'reach', be: 'min(size.width, size.depth) / 2' },
    { part: 'post', name: 'post', size: [0.1, 0.1, 'size.height'], slot: 'post' },
    { op: 'box', name: 'tread', size: ['reach - 0.05', 0.3, 0.04], at: [0, 0, 0] },
    {
      op: 'place',
      name: 'tread-${i}',
      of: 'tread',
      at: ['reach / 2 * cos(i * turnEach)', 'reach / 2 * sin(i * turnEach)', '(i + 1) * rise'],
      turn: [0, 0, 'i * turnEach'],
      scale: [1, 1, 1],
      repeat: { i: [0, 'treads'] },
    },
    { op: 'join', name: 'stair', of: 'post', with: ['tread-*'] },
  ],
  checks: [['rise', 0.15, 0.23]],
}

export const CHAIR: Recipe = {
  recipe: 'seating/chair',
  version: 1,
  name: 'Chair',
  family: 'seating',
  out: 'chair',
  size: { width: [0.4, 0.6], depth: [0.42, 0.6], height: [0.7, 1] },
  design: {
    seat: { normal: [0.45, 0.015], low: 0.42, high: 0.48, unit: 'm' },
    splay: { uniform: [0, 4], unit: 'deg' },
    back: { pick: [['slats', 2], ['cane', 1]] },
  },
  vary: { squash: [-0.005, 0.005] },
  slots: { frame: 'timber', seat: 'cane' },
  steps: [
    { let: 'board', be: 0.025 },
    { let: 'legHeight', be: 'seat - board' },
    { part: 'leg', name: 'legs', size: [0.035, 0.035, 'legHeight'], values: { splay: 'splay' }, place: { corners: 'floor', inset: 0.03 }, slot: 'frame' },
    { part: 'board', name: 'seat', size: ['size.width * (1 + squash)', 'size.depth', 'board'], place: { on: 'legs.top' }, slot: 'seat' },
    { part: 'slats', name: 'backrest', size: ['size.width', 0.02, 'size.height - seat'], place: { on: 'seat.back' }, slot: 'frame', when: "back == 'slats'" },
    { part: 'cane', name: 'backrest', size: ['size.width', 0.02, 'size.height - seat'], place: { on: 'seat.back' }, slot: 'seat', when: "back == 'cane'" },
    { op: 'join', name: 'chair', of: 'seat', with: ['legs', 'backrest'] },
  ],
  anchors: { sit: 'seat.top', lean: 'backrest.front' },
  checks: [
    ['seat', 0.38, 0.48],
    ['size.height - seat', 0.2, 0.6],
  ],
}

export const SHELF_BAY: Recipe = {
  recipe: 'storage/shelf-bay',
  version: 1,
  name: 'Shelf bay',
  family: 'storage',
  out: 'bay',
  inputs: {
    width: { start: 0.9, least: 0.6, most: 1.2, unit: 'm' },
    height: { start: 2, least: 1.2, most: 2.4, unit: 'm' },
    shelves: { start: 5, least: 2, most: 8, unit: 'count' },
  },
  slots: { frame: 'steel', shelf: 'steel' },
  steps: [
    { part: 'post', name: 'upright', size: [0.05, 0.4, 'height'], slot: 'frame' },
    { part: 'post', name: 'upright-far', size: [0.05, 0.4, 'height'], place: { beside: 'upright', side: 'right', gap: ['width - 0.1', 0, 0] }, slot: 'frame' },
    {
      part: 'shelf',
      name: 'shelf-${s}',
      size: ['width - 0.1', 0.4, 0.02],
      place: { from: 'upright.right', to: 'upright-far.left', gap: [0, 0, '0.1 + s * (height - 0.2) / (shelves - 1)'] },
      slot: 'shelf',
      repeat: { s: [0, 'shelves'] },
    },
    { op: 'join', name: 'bay', of: 'upright', with: ['upright-far', 'shelf-*'] },
  ],
}

export const SHELF_RUN: Recipe = {
  recipe: 'storage/shelf-run',
  version: 1,
  name: 'Shelf run',
  family: 'storage',
  out: 'run',
  inputs: { height: { start: 2, least: 1.2, most: 2.4, unit: 'm' } },
  steps: [
    { let: 'bays', be: 'max(1, floor(host.length / 0.9))' },
    { let: 'width', be: 'clamp(host.length / bays, 0.6, 1.2)' },
    { use: 'storage/shelf-bay', name: 'bay-${b}', values: { width: 'width', height: 'height' }, place: { on: 'floor', gap: ['b * width', 0, 0] }, repeat: { b: [0, 'bays'] } },
    { op: 'join', name: 'run', of: 'bay-0', with: ['bay-*'] },
  ],
}

/** Every worked example, by its id. */
export const RECIPE_EXAMPLES: readonly Recipe[] = [LOUVRES, BRICK_SCREEN, SPIRAL_STAIR, CHAIR, SHELF_BAY, SHELF_RUN]
