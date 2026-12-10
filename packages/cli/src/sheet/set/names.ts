/**
 * SHT-66: the names of the construction set's families, in the set's order: the names a firm's
 * sheet list may give. Kept apart from the registry (`families.ts`) so that reading a firm's file
 * loads nothing of the drawing.
 */
export const SET_FAMILY_NAMES = [
  'cover', 'site', 'setting-out', 'plans', 'roof', 'services', 'elevations', 'sections',
  'interior-elevations', 'wall-types', 'details', 'structure', 'schedules', 'take-off',
] as const

export type SetFamilyName = (typeof SET_FAMILY_NAMES)[number]
